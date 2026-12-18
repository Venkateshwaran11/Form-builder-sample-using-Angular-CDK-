const userService = require('../services/userService')

exports.getAllUsers = async (req, res) => {
    try {
        const actorId = req.user?.user || req.user?.id || req.user?._id
        if (!actorId) {
            return res.status(401).json({ message: 'Unauthorized: Invalid user identification' })
        }

        const actor = await userService.getUserRole(actorId)
        if (!actor) {
            return res.status(401).json({ message: 'Unauthorized: User not found' })
        }
        if (actor.role !== 'admin') {
            return res.status(403).json({ message: 'Only administrators can view users' })
        }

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
            users,
            totalUsers: users.length,
            activeUsers: activeUsersCount,
            inactiveUsers: inactiveUsersCount
        }
        return res.status(200).json(responseData)
    } catch (error) {
        console.error('Error fetching users:', error)
        return res.status(500).json({ message: error.message })
    }
}

exports.updateUser = async (req, res) => {
    try {
        const actorId = req.user?.user || req.user?.id || req.user?._id
        if (!actorId) {
            return res.status(401).json({ message: 'Unauthorized: Invalid user identification' })
        }

        const actor = await userService.getUserRole(actorId)
        if (!actor) {
            return res.status(401).json({ message: 'Unauthorized: User not found' })
        }
        if (actor.role !== 'admin') {
            return res.status(403).json({ message: 'Only administrators can update users' })
        }

        const body = req.body
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            return res.status(400).json({ message: 'A user update payload is required' })
        }

        const { username, email, role, isActive } = body
        if (
            typeof username !== 'string' ||
            !username.trim() ||
            typeof email !== 'string' ||
            !email.trim() ||
            !['user', 'admin'].includes(role) ||
            typeof isActive !== 'boolean'
        ) {
            return res.status(400).json({ message: 'Name, email, role, and active status are required' })
        }

        const normalizedEmail = email.trim().toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({ message: 'A valid email address is required' })
        }

        const updates = {
            username: username.trim(),
            email: normalizedEmail,
            role,
            isActive
        }
        if (body.bio !== undefined) {
            if (typeof body.bio !== 'string') {
                return res.status(400).json({ message: 'Bio must be a string' })
            }
            const normalizedBio = body.bio.trim()
            if (Array.from(normalizedBio).length > 500) {
                return res.status(400).json({ message: 'Bio must be 500 characters or fewer' })
            }
            updates.bio = normalizedBio
        }
        for (const field of ['department', 'designation', 'phone']) {
            if (body[field] !== undefined && typeof body[field] !== 'string') {
                return res.status(400).json({ message: `${field} must be a string` })
            }
            updates[field] = typeof body[field] === 'string' ? body[field].trim() : ''
        }

        const user = await userService.updateUser(req.params.id, updates)
        if (!user) {
            return res.status(404).json({ message: 'User not found' })
        }

        return res.status(200).json({ message: 'User updated successfully', user })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'This email is already used by another user' })
        }
        if (error.name === 'ValidationError' || error.name === 'CastError') {
            return res.status(400).json({ message: error.message })
        }

        console.error('Error updating user:', error)
        return res.status(500).json({ message: 'Failed to update user' })
    }
}
