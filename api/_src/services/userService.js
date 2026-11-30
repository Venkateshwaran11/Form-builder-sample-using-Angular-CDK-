const User = require('../models/User')

async function getAllUsers() {
    const users = await User.find({})
        .select('-password -resetPasswordToken -resetPasswordExpires')
        .sort({ createdAt: 1 })
    return users
}

async function getUserRole(userId) {
    return User.findById(userId).select('role')
}

async function updateUser(userId, updates) {
    const user = await User.findById(userId)
    if (!user) {
        return null
    }

    Object.assign(user, updates)
    await user.save()
    return User.findById(userId).select('-password -resetPasswordToken -resetPasswordExpires')
}

module.exports = {
    getAllUsers,
    getUserRole,
    updateUser
}