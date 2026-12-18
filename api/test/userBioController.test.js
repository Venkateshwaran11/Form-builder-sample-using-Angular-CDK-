const test = require('node:test');
const assert = require('node:assert/strict');

const userServicePath = require.resolve('../_src/services/userService');
const controllerPath = require.resolve('../_src/controllers/userController');
const userService = require(userServicePath);

const originalGetUserRole = userService.getUserRole;
const originalUpdateUser = userService.updateUser;

function loadController() {
  delete require.cache[controllerPath];
  return require(controllerPath);
}

function createRes() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

function baseBody(overrides = {}) {
  return {
    username: 'Updated Name',
    email: 'updated@example.com',
    role: 'user',
    isActive: true,
    ...overrides
  };
}

function mockAdminAndUpdate(updateImplementation) {
  userService.getUserRole = async () => ({ role: 'admin' });
  userService.updateUser = updateImplementation;
  return loadController();
}

test.afterEach(() => {
  userService.getUserRole = originalGetUserRole;
  userService.updateUser = originalUpdateUser;
  delete require.cache[controllerPath];
});

test('admin update succeeds', async () => {
  const controller = mockAdminAndUpdate(async (id, updates) => ({ id, ...updates }));
  const req = { params: { id: 'user-1' }, user: { id: 'admin-1' }, body: baseBody({ bio: 'Hello' }) };
  const res = createRes();

  await controller.updateUser(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.message, 'User updated successfully');
});

test('500-character normal and emoji bios are accepted', async (t) => {
  for (const [label, bio] of [['normal', 'a'.repeat(500)], ['emoji', '😀'.repeat(500)]]) {
    await t.test(label, async () => {
      let captured;
      const controller = mockAdminAndUpdate(async (id, updates) => {
        captured = updates;
        return { id, ...updates };
      });
      const req = { params: { id: 'user-1' }, user: { id: 'admin-1' }, body: baseBody({ bio }) };
      const res = createRes();

      await controller.updateUser(req, res);

      assert.equal(res.statusCode, 200);
      assert.equal(captured.bio, bio);
    });
  }
});

test('501-character normal and emoji bios are rejected', async (t) => {
  for (const [label, bio] of [['normal', 'a'.repeat(501)], ['emoji', '😀'.repeat(501)]]) {
    await t.test(label, async () => {
      let updateCalls = 0;
      const controller = mockAdminAndUpdate(async () => {
        updateCalls++;
        return {};
      });
      const req = { params: { id: 'user-1' }, user: { id: 'admin-1' }, body: baseBody({ bio }) };
      const res = createRes();

      await controller.updateUser(req, res);

      assert.equal(res.statusCode, 400);
      assert.equal(updateCalls, 0);
    });
  }
});

test('empty and whitespace-only bio values normalize to an empty string and update', async (t) => {
  for (const bio of ['', '   \t\n']) {
    await t.test(JSON.stringify(bio), async () => {
      let captured;
      const controller = mockAdminAndUpdate(async (id, updates) => {
        captured = updates;
        return { id, ...updates };
      });
      const req = { params: { id: 'user-1' }, user: { id: 'admin-1' }, body: baseBody({ bio }) };
      const res = createRes();

      await controller.updateUser(req, res);

      assert.equal(res.statusCode, 200);
      assert.equal(captured.bio, '');
    });
  }
});

test('omitted bio is not included in updates and mock persistence preserves existing bio', async () => {
  const persisted = { id: 'user-1', bio: 'Existing bio', username: 'Old', email: 'old@example.com', role: 'user', isActive: true };
  const controller = mockAdminAndUpdate(async (id, updates) => {
    assert.equal(Object.prototype.hasOwnProperty.call(updates, 'bio'), false);
    Object.assign(persisted, updates);
    return persisted;
  });
  const req = { params: { id: 'user-1' }, user: { id: 'admin-1' }, body: baseBody() };
  const res = createRes();

  await controller.updateUser(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(persisted.bio, 'Existing bio');
});

test('non-string bio returns 400', async () => {
  let updateCalls = 0;
  const controller = mockAdminAndUpdate(async () => {
    updateCalls++;
    return {};
  });
  const req = { params: { id: 'user-1' }, user: { id: 'admin-1' }, body: baseBody({ bio: 123 }) };
  const res = createRes();

  await controller.updateUser(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, 'Bio must be a string');
  assert.equal(updateCalls, 0);
});

test('non-admin update returns 403', async () => {
  userService.getUserRole = async () => ({ role: 'user' });
  userService.updateUser = async () => {
    throw new Error('updateUser should not be called');
  };
  const controller = loadController();
  const req = { params: { id: 'user-1' }, user: { id: 'user-2' }, body: baseBody({ bio: 'Hello' }) };
  const res = createRes();

  await controller.updateUser(req, res);

  assert.equal(res.statusCode, 403);
});

test('invalid bio causes no partial updates and leaves mock persistence unchanged', async () => {
  const persisted = { id: 'user-1', username: 'Original', email: 'original@example.com', role: 'user', isActive: true, bio: 'Original bio' };
  let updateCalls = 0;
  const controller = mockAdminAndUpdate(async (id, updates) => {
    updateCalls++;
    Object.assign(persisted, updates);
    return persisted;
  });
  const req = {
    params: { id: 'user-1' },
    user: { id: 'admin-1' },
    body: baseBody({ username: 'Would Be Changed', email: 'changed@example.com', bio: '😀'.repeat(501) })
  };
  const res = createRes();

  await controller.updateUser(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(updateCalls, 0);
  assert.deepEqual(persisted, {
    id: 'user-1',
    username: 'Original',
    email: 'original@example.com',
    role: 'user',
    isActive: true,
    bio: 'Original bio'
  });
});

test('valid changes are persisted by mock persistence', async () => {
  const persisted = { id: 'user-1', username: 'Original', email: 'original@example.com', role: 'user', isActive: false, bio: 'Original bio' };
  const controller = mockAdminAndUpdate(async (id, updates) => {
    Object.assign(persisted, updates);
    return { id, ...persisted };
  });
  const req = {
    params: { id: 'user-1' },
    user: { id: 'admin-1' },
    body: baseBody({ username: '  Valid Name  ', email: '  VALID@example.com  ', role: 'admin', isActive: false, bio: '  Valid bio  ' })
  };
  const res = createRes();

  await controller.updateUser(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    { username: persisted.username, email: persisted.email, role: persisted.role, isActive: persisted.isActive, bio: persisted.bio },
    { username: 'Valid Name', email: 'valid@example.com', role: 'admin', isActive: false, bio: 'Valid bio' }
  );
});
