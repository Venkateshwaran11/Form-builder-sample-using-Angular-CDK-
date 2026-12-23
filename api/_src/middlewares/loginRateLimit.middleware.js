const crypto = require('crypto');
const mongoose = require('mongoose');

const WINDOW_MS = 15 * 60 * 1000;
const IP_LIMIT = 20;
const EMAIL_FAILURE_LIMIT = 5;
const COLLECTION_NAME = 'loginRateLimits';
const LOCK_COLLECTION_NAME = 'loginRateLocks';
const LOCK_MS = 30 * 1000;
const LOCK_WAIT_MS = 2500;

function normalizeEmail(email) {
    return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function hashIdentifier(identifier) {
    return crypto.createHash('sha256').update(identifier).digest('hex');
}

function getClientIp(req) {
    return req.ip || req.socket?.remoteAddress || 'unknown';
}

function retryAfterSeconds(expiresAt, now = new Date()) {
    return Math.max(1, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 1000));
}

async function getCollection(collectionName = COLLECTION_NAME) {
    try {
        if (mongoose.connection.readyState !== 1) {
            await mongoose.connection.asPromise();
        }

        if (!mongoose.connection.db) {
            return null;
        }

        return mongoose.connection.db.collection(collectionName);

    } catch (error) {
        console.error('MongoDB collection access failed:', {
            collectionName,
            message: error.message
        });

        return null;
    }
}

async function ensureIndexes(collection) {
    await Promise.all([
        collection.createIndex({ key: 1 }, { unique: true }),
        collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    ]);
}

async function ensureLockIndexes(collection) {
    await Promise.all([
        collection.createIndex({ key: 1 }, { unique: true }),
        collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    ]);
}

function sleep(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function acquireEmailLock(collection, key) {
    const owner = crypto.randomBytes(16).toString('hex');
    const now = new Date();

    const expiredLockResult = await collection.findOneAndUpdate(
        { key, expiresAt: { $lte: now } },
        { $set: { owner, expiresAt: new Date(now.getTime() + LOCK_MS) } },
        { returnDocument: 'after' }
    );
    const expiredLock = expiredLockResult && Object.prototype.hasOwnProperty.call(expiredLockResult, 'value')
        ? expiredLockResult.value
        : expiredLockResult;

    if (expiredLock) {
        return owner;
    }

    const existingLock = await collection.findOne({ key });
    if (!existingLock) {
        try {
            await collection.insertOne({
                key,
                owner,
                expiresAt: new Date(now.getTime() + LOCK_MS)
            });
            return owner;
        } catch (error) {
            if (error?.code !== 11000) {
                throw error;
            }
        }
    }

    return null;
}

async function acquireEmailLockWithWait(collection, key) {
    const waitUntil = Date.now() + LOCK_WAIT_MS;

    while (Date.now() < waitUntil) {
        const owner = await acquireEmailLock(collection, key);
        if (owner) {
            return owner;
        }
        await sleep(25);
    }

    return null;
}

async function releaseEmailLock(collection, key, owner) {
    await collection.deleteOne({ key, owner });
}

async function getCounter(collection, key, now) {
    return collection.findOne({
        key,
        expiresAt: { $gt: now }
    });
}

async function incrementCounter(collection, key, now) {
    const activeCounterResult = await collection.findOneAndUpdate(
        { key, expiresAt: { $gt: now } },
        { $inc: { count: 1 } },
        { returnDocument: 'after' }
    );
    const activeCounter = activeCounterResult && Object.prototype.hasOwnProperty.call(activeCounterResult, 'value')
        ? activeCounterResult.value
        : activeCounterResult;

    if (activeCounter) {
        return activeCounter;
    }

    await collection.updateOne(
        {
            key,
            $or: [
                { expiresAt: { $exists: false } },
                { expiresAt: { $lte: now } }
            ]
        },
        {
            $set: {
                count: 1,
                expiresAt: new Date(now.getTime() + WINDOW_MS)
            }
        },
        { upsert: true }
    );

    return collection.findOne({ key });
}

async function getOrCreateExpiredCounter(collection, key, now) {
    const counter = await getCounter(collection, key, now);
    if (counter) {
        return counter;
    }

    await collection.updateOne(
        {
            key,
            $or: [
                { expiresAt: { $exists: false } },
                { expiresAt: { $lte: now } }
            ]
        },
        {
            $set: {
                count: 0,
                expiresAt: new Date(now.getTime() + WINDOW_MS)
            }
        },
        { upsert: true }
    );

    return collection.findOne({ key });
}

function sendTooManyRequests(res, retryAfterSeconds) {
    res.set('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({
        message: 'Too many login attempts. Please try again later.'
    });
}

module.exports = async function loginRateLimit(req, res, next) {
    const requestStartedAt = Date.now();
    const collection = await getCollection();
    const lockCollection = await getCollection(LOCK_COLLECTION_NAME);
    if (!collection || !lockCollection) {
        return res.status(503).json({
            message: 'Login service temporarily unavailable.'
        });
    }

    // Promise.resolve(ensureIndexes(collection)).catch(() => {
    //     // A duplicate index failure must not expose storage details.
    // });
    // Promise.resolve(ensureLockIndexes(lockCollection)).catch(() => {});

    const now = new Date();
    const normalizedEmail = normalizeEmail(req.body?.email);
    const ip = getClientIp(req);
    const ipKey = `ip:${hashIdentifier(ip)}`;
    const emailKey = normalizedEmail ? `email:${hashIdentifier(normalizedEmail)}` : null;

    (async () => {
        let stepStarted = Date.now();
        const ipCounter = await getOrCreateExpiredCounter(collection, ipKey, now);
        console.log('IP counter operation:', Date.now() - stepStarted, 'ms');
        if (ipCounter && ipCounter.count >= IP_LIMIT) {
            return sendTooManyRequests(res, retryAfterSeconds(ipCounter.expiresAt, now));
        }

        if (emailKey) {
            let stepStarted = Date.now();
            const emailCounter = await getCounter(collection, emailKey, now);
            console.log('Email counter operation:', Date.now() - stepStarted, 'ms');
            if (emailCounter && emailCounter.count >= EMAIL_FAILURE_LIMIT) {
                return sendTooManyRequests(res, retryAfterSeconds(emailCounter.expiresAt, now));
            }

             stepStarted = Date.now();
            const lockOwner = await acquireEmailLockWithWait(lockCollection, emailKey);
            console.log('lockOwner operation:', Date.now() - stepStarted, 'ms');
            console.log('Email lock acquired:', {
                lockWaitMs: Date.now() - requestStartedAt
            });
            if (!lockOwner) {
                return res.status(503).json({
                    message: 'Login service temporarily unavailable.'
                });
            }
             stepStarted = Date.now();
            const emailCounterAfterLock = await getCounter(collection, emailKey, new Date());
            console.log('EmailCounterAfterLock counter operation:', Date.now() - stepStarted, 'ms');
            if (emailCounterAfterLock && emailCounterAfterLock.count >= EMAIL_FAILURE_LIMIT) {
                await releaseEmailLock(lockCollection, emailKey, lockOwner);
                return sendTooManyRequests(
                    res,
                    retryAfterSeconds(emailCounterAfterLock.expiresAt)
                );
            }

            res.once('finish', () => {
                console.log('Login request timing:', {
                    statusCode: res.statusCode,
                    totalMs: Date.now() - requestStartedAt
                });
                (async () => {
                if (res.locals.loginFailureType === 'credential_failure') {
                        await incrementCounter(collection, emailKey, new Date());
                }
                    await releaseEmailLock(lockCollection, emailKey, lockOwner);
                })().catch(async () => {
                    await releaseEmailLock(lockCollection, emailKey, lockOwner).catch(() => {});
                });
            });
        }
        stepStarted = Date.now();
        const incrementedIpCounter = await incrementCounter(collection, ipKey, now);
        console.log('Incremented IP counter operation:', Date.now() - stepStarted, 'ms');
        if (incrementedIpCounter.count > IP_LIMIT) {
            return sendTooManyRequests(res, retryAfterSeconds(incrementedIpCounter.expiresAt, now));
        }
        console.log('Rate limiter completed:', {
            middlewareMs: Date.now() - requestStartedAt
        });
        next();
    })().catch(() => {
        if (!res.headersSent) {
            return res.status(503).json({
                message: 'Login service temporarily unavailable.'
            });
        }
    });
};

module.exports.normalizeEmail = normalizeEmail;
module.exports.getClientIp = getClientIp;
