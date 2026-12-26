require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const swaggerJSDoc = require('swagger-jsdoc');
if(process.env.ENVIRONMENT==='LOCAL'){
  const dns = require('node:dns');
  dns.setServers(['1.1.1.1', '8.8.8.8']);
}
const fs = require('fs');


console.log("Server started at:", new Date().toISOString());
console.log("PID:", process.pid);

const app = express();
// app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/formbuilder';

// Middlewares
app.use(cors({ exposedHeaders: ['Retry-After'] }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Create local uploads directory if it does not exist
const uploadsDir = process.env.VERCEL ? '/tmp/uploads' : path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve uploaded files statically
app.use('/uploads', express.static(uploadsDir));

// Serve static files in production (only if NOT on Vercel)
if (process.env.NODE_ENV === 'production' && !process.env.VERCEL) {
  const distPath = path.join(__dirname, '../dist/browser');
  app.use(express.static(distPath));
}

const { initInactivityCron, initTrashPurgeCron, checkAndDeactivateInactiveUsers ,dailyMonitorLoginUsers} = require('./_src/services/cronService');
const { purgeExpiredTrash } = require('./_src/services/formTrashService');

// Database Connection
async function connectDB(){
await mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('✅ Connected to MongoDB');
    // Run in-memory cron only in persistent environments (local / VPS), Vercel uses Vercel Cron endpoint
    if (!process.env.VERCEL) {
      initInactivityCron();
      initTrashPurgeCron();
    }
  })
  .catch(err =>{
  const servers = err.reason?.servers;

  const serverDetails = servers instanceof Map
    ? Array.from(servers.entries()).map(([address, server]) => ({
        address,
        type: server.type,
        error: server.error?.message || null
      }))
    : [];

  console.error('❌ MongoDB Connection Failed:', {
    name: err.name,
    message: err.message,
    cause: err.cause?.message || null,
    servers: serverDetails
  })
})
}
connectDB()
const swaggerOptions = require('./swagger.json');
const swaggerSpec = swaggerJSDoc(swaggerOptions);
app.use('/api-docs',swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/api-json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
});
const formRoutes = require('./_src/routes/formRoutes');
const responseRoutes = require('./_src/routes/responseRoutes');
const uploadRoutes = require('./_src/routes/uploadRoutes');
const authRoutes = require('./_src/routes/registerandLoginRoutes');
const AIroutes = require('./_src/routes/aiRoutes');
const userRoutes = require('./_src/routes/userRoutes')
// --- API ROUTES ---
app.use('/api/forms', formRoutes);
app.use('/api/responses', responseRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/auth',authRoutes);
app.use('/api/AI/',AIroutes);
app.use('/api/users/',userRoutes)
// --- VERCEL CRON ENDPOINT ---
app.get('/api/cron/inactivity', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    const result = await checkAndDeactivateInactiveUsers();
    await dailyMonitorLoginUsers();
    const purgeResult = await purgeExpiredTrash();
    res.status(200).json({ success: true, ...result, purge: purgeResult });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/cron/trash-purge', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    const result = await purgeExpiredTrash();
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// Single Page Application (SPA) Support for Angular
// This catch-all route should be AFTER all API routes
if (process.env.NODE_ENV === 'production' && !process.env.VERCEL) {
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../dist/browser', 'index.html'));
  });
}

if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 Server is running on http://localhost:${PORT}`);
  });
}

module.exports = app;
