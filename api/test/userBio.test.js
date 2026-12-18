const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../_src/models/User');

function createUserWithBio(bio) {
  return new User({
    username: 'Bio Test',
    email: 'bio-test@example.com',
    password: 'required-for-validation',
    bio
  });
}

async function hasBioValidationError(bio) {
  try {
    await createUserWithBio(bio).validate();
    return false;
  } catch (error) {
    return Boolean(error.errors && error.errors.bio);
  }
}

test('normal text bio of 500 code points is valid', async () => {
  assert.equal(await hasBioValidationError('a'.repeat(500)), false);
});

test('normal text bio of 501 code points is invalid', async () => {
  assert.equal(await hasBioValidationError('a'.repeat(501)), true);
});

test('emoji bio of 500 code points is valid', async () => {
  assert.equal(await hasBioValidationError('😀'.repeat(500)), false);
});

test('emoji bio of 501 code points is invalid', async () => {
  assert.equal(await hasBioValidationError('😀'.repeat(501)), true);
});

test('empty bio is valid', async () => {
  assert.equal(await createUserWithBio('').validate().then(() => false, () => true), false);
});
