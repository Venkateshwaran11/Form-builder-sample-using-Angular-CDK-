const userService = require('../services/userService')

exports.getAllUsers = async (req, res) => {
    try {
        const users = await userService.getAllUsers()
        let activeUsersCount = 0
        let inactiveUsersCount = 0
        for (const user of users) {
            if (user.isActive) {
                activeUsersCount++
            } else {
                inactiveUsersCount++
            }
        }
        const responseData = {
            users : users,
            totalUsers: users.length,
            activeUsers: activeUsersCount,
            inactiveUsers: inactiveUsersCount
        }
        res.status(200).json(responseData)
    } catch (error) {
        console.error('Error fetching users:', error)
        res.status(500).json({ message: error.message })
    }
}