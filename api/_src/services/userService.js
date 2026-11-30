const User = require('../models/User')

async function getAllUsers() {
    const users = await User.find({}).sort({ createdAt: 1 })
    return users

}

module.exports = {
    getAllUsers
}