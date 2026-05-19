import express from 'express';
import { createServer as createViteServer } from 'vite';
import Database from 'better-sqlite3';

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());

// Initialize SQLite Database
const db = new Database('database.sqlite', { verbose: console.log });

// Create tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL,
    status TEXT NOT NULL,
    photoURL TEXT,
    motivationalPhrase TEXT,
    tutorial TEXT,
    achievements TEXT,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    orderNumber TEXT NOT NULL,
    value REAL NOT NULL,
    date TEXT NOT NULL,
    sellerId TEXT NOT NULL,
    sellerName TEXT NOT NULL,
    isNewClient INTEGER NOT NULL,
    clientName TEXT,
    clientCNPJ TEXT,
    brand TEXT NOT NULL,
    status TEXT NOT NULL,
    type TEXT NOT NULL,
    priceTable TEXT NOT NULL,
    paymentType TEXT NOT NULL,
    paymentTermDays INTEGER,
    notes TEXT,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY,
    sellerId TEXT NOT NULL,
    name TEXT NOT NULL,
    cnpj TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    type TEXT NOT NULL,
    stage TEXT NOT NULL,
    priceTable TEXT NOT NULL,
    tags TEXT,
    notes TEXT,
    lossReason TEXT,
    productsInterest TEXT,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    sku TEXT NOT NULL,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    category TEXT NOT NULL,
    priceBlue REAL NOT NULL,
    priceGreen REAL NOT NULL,
    priceBlack REAL NOT NULL,
    active INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    month TEXT NOT NULL,
    monthlyGoal REAL NOT NULL,
    challengeGoal REAL NOT NULL,
    megaGoal REAL NOT NULL,
    weeklyGoal REAL NOT NULL,
    dailyGoal REAL NOT NULL,
    goalPurafor REAL NOT NULL,
    goalReavita REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS financial_records (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    orderReference TEXT NOT NULL,
    value REAL NOT NULL,
    date TEXT NOT NULL,
    month TEXT NOT NULL,
    launchedBy TEXT NOT NULL,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS activity_feed (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    userName TEXT NOT NULL,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    value REAL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    toUserId TEXT NOT NULL,
    fromUserId TEXT,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    relatedId TEXT,
    read INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS contact_logs (
    id TEXT PRIMARY KEY,
    leadId TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    notes TEXT,
    createdAt TEXT NOT NULL,
    FOREIGN KEY (leadId) REFERENCES leads(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    productId TEXT NOT NULL,
    productName TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unitPrice REAL NOT NULL,
    FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
  );
`);

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running!' });
});

// Users API
app.get('/api/users', (req, res) => {
  try {
    const users = db.prepare('SELECT * FROM users').all();
    
    const parsedUsers = users.map((user: any) => {
      let tutorial = {};
      let achievements = [];
      
      try { tutorial = JSON.parse(user.tutorial || '{}'); } catch (e) {}
      try { achievements = JSON.parse(user.achievements || '[]'); } catch (e) {}
      
      return {
        ...user,
        tutorial,
        achievements
      };
    });
    
    res.json(parsedUsers);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

app.post('/api/users', (req, res) => {
  try {
    const { id, name, email, role, status, photoURL, motivationalPhrase, tutorial, achievements, createdAt } = req.body;
    
    const stmt = db.prepare(`
      INSERT INTO users (
        id, name, email, role, status, photoURL, motivationalPhrase, tutorial, achievements, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id, name, email, role, status, 
      photoURL || null, 
      motivationalPhrase || null, 
      JSON.stringify(tutorial || {}), 
      JSON.stringify(achievements || []), 
      createdAt
    );
    
    res.status(201).json({ id, name, email, role, status });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create user' });
  }
});

app.patch('/api/users/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    // Build dynamic update query
    const keys = Object.keys(updates);
    if (keys.length === 0) return res.json({ success: true });
    
    const setClause = keys.map(k => `${k} = ?`).join(', ');
    const values = keys.map(k => {
      if (k === 'tutorial' || k === 'achievements') {
        return JSON.stringify(updates[k]);
      }
      return updates[k];
    });
    
    const stmt = db.prepare(`UPDATE users SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// Orders API
app.get('/api/orders', (req, res) => {
  try {
    const orders = db.prepare('SELECT * FROM orders').all();
    // Fetch items for each order
    const ordersWithItems = orders.map((order: any) => {
      const items = db.prepare('SELECT * FROM order_items WHERE orderId = ?').all(order.id);
      return {
        ...order,
        isNewClient: Boolean(order.isNewClient),
        items
      };
    });
    res.json(ordersWithItems);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

app.post('/api/orders', (req, res) => {
  try {
    const { 
      id, orderNumber, value, date, sellerId, sellerName, 
      isNewClient, clientName, clientCNPJ, brand, status, 
      type, priceTable, paymentType, paymentTermDays, notes, 
      createdAt, items 
    } = req.body;

    const stmt = db.prepare(`
      INSERT INTO orders (
        id, orderNumber, value, date, sellerId, sellerName, 
        isNewClient, clientName, clientCNPJ, brand, status, 
        type, priceTable, paymentType, paymentTermDays, notes, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id, orderNumber, value, date, sellerId, sellerName, 
      isNewClient ? 1 : 0, clientName, clientCNPJ, brand, status, 
      type, priceTable, paymentType, paymentTermDays, notes, createdAt
    );

    // Insert items if present
    if (items && Array.isArray(items)) {
      const itemStmt = db.prepare('INSERT INTO order_items (id, orderId, productId, productName, quantity, unitPrice) VALUES (?, ?, ?, ?, ?, ?)');
      items.forEach(item => {
        itemStmt.run(item.id || Math.random().toString(36).substr(2, 9), id, item.productId, item.productName, item.quantity, item.unitPrice);
      });
    }

    res.status(201).json({ id, orderNumber, status });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create order' });
  }
});

app.patch('/api/orders/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    const keys = Object.keys(updates);
    if (keys.length === 0) return res.json({ success: true });
    
    const setClause = keys.map(k => `${k} = ?`).join(', ');
    const values = keys.map(k => updates[k]);
    
    const stmt = db.prepare(`UPDATE orders SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update order' });
  }
});

// Leads API
app.get('/api/leads', (req, res) => {
  try {
    const leads = db.prepare('SELECT * FROM leads').all();
    
    // Fetch contact logs and notes for each lead
    const leadsWithDetails = leads.map((lead: any) => {
      const contactLog = db.prepare('SELECT * FROM contact_logs WHERE leadId = ? ORDER BY createdAt DESC').all(lead.id);
      
      // Parse JSON fields if they were stored as strings
      let tags = [];
      let notes = [];
      let productsInterest = [];
      
      try { tags = JSON.parse(lead.tags || '[]'); } catch (e) {}
      try { notes = JSON.parse(lead.notes || '[]'); } catch (e) {}
      try { productsInterest = JSON.parse(lead.productsInterest || '[]'); } catch (e) {}
      
      return {
        ...lead,
        tags,
        notes,
        productsInterest,
        contactLog
      };
    });
    
    res.json(leadsWithDetails);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch leads' });
  }
});

app.post('/api/leads', (req, res) => {
  try {
    const { 
      id, sellerId, name, cnpj, whatsapp, type, stage, 
      priceTable, tags, notes, lossReason, productsInterest, createdAt 
    } = req.body;
    
    const stmt = db.prepare(`
      INSERT INTO leads (
        id, sellerId, name, cnpj, whatsapp, type, stage, 
        priceTable, tags, notes, lossReason, productsInterest, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id, sellerId, name, cnpj, whatsapp, type, stage, 
      priceTable, 
      JSON.stringify(tags || []), 
      JSON.stringify(notes || []), 
      lossReason || null, 
      JSON.stringify(productsInterest || []), 
      createdAt
    );
    
    res.status(201).json({ id, name, stage });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create lead' });
  }
});

app.patch('/api/leads/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    const keys = Object.keys(updates);
    if (keys.length === 0) return res.json({ success: true });
    
    const setClause = keys.map(k => `${k} = ?`).join(', ');
    const values = keys.map(k => {
      if (['tags', 'notes', 'productsInterest'].includes(k)) {
        return JSON.stringify(updates[k]);
      }
      return updates[k];
    });
    
    const stmt = db.prepare(`UPDATE leads SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update lead' });
  }
});

// Products API
app.get('/api/products', (req, res) => {
  try {
    const products = db.prepare('SELECT * FROM products').all();
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

app.post('/api/products', (req, res) => {
  try {
    const { id, sku, name, brand, category, priceBlue, priceGreen, priceBlack, active } = req.body;
    const stmt = db.prepare('INSERT INTO products (id, sku, name, brand, category, priceBlue, priceGreen, priceBlack, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    stmt.run(id, sku, name, brand, category, priceBlue, priceGreen, priceBlack, active ? 1 : 0);
    res.status(201).json({ id, sku, name, brand, category, priceBlue, priceGreen, priceBlack, active });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create product' });
  }
});

// Goals API
app.get('/api/goals', (req, res) => {
  try {
    const goals = db.prepare('SELECT * FROM goals').all();
    res.json(goals);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch goals' });
  }
});

app.post('/api/goals', (req, res) => {
  try {
    const { id, userId, month, monthlyGoal, challengeGoal, megaGoal, weeklyGoal, dailyGoal, goalPurafor, goalReavita } = req.body;
    const stmt = db.prepare('INSERT INTO goals (id, userId, month, monthlyGoal, challengeGoal, megaGoal, weeklyGoal, dailyGoal, goalPurafor, goalReavita) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    stmt.run(id, userId, month, monthlyGoal, challengeGoal, megaGoal, weeklyGoal, dailyGoal, goalPurafor, goalReavita);
    res.status(201).json({ id, userId, month, monthlyGoal, challengeGoal, megaGoal, weeklyGoal, dailyGoal, goalPurafor, goalReavita });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create goal' });
  }
});

// Financial Records API
app.get('/api/financial-records', (req, res) => {
  try {
    const records = db.prepare('SELECT * FROM financial_records').all();
    res.json(records);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch financial records' });
  }
});

app.post('/api/financial-records', (req, res) => {
  try {
    const { id, type, orderReference, value, date, month, launchedBy, notes } = req.body;
    const stmt = db.prepare('INSERT INTO financial_records (id, type, orderReference, value, date, month, launchedBy, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    stmt.run(id, type, orderReference, value, date, month, launchedBy, notes);
    res.status(201).json({ id, type, orderReference, value, date, month, launchedBy, notes });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create financial record' });
  }
});

// Activity Feed API
app.get('/api/activity-feed', (req, res) => {
  try {
    const feed = db.prepare('SELECT * FROM activity_feed ORDER BY createdAt DESC LIMIT 50').all();
    res.json(feed);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch activity feed' });
  }
});

app.post('/api/activity-feed', (req, res) => {
  try {
    const { id, userId, userName, type, message, value, createdAt } = req.body;
    const stmt = db.prepare('INSERT INTO activity_feed (id, userId, userName, type, message, value, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)');
    stmt.run(id, userId, userName, type, message, value, createdAt);
    res.status(201).json({ id, userId, userName, type, message, value, createdAt });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create activity feed item' });
  }
});

// Notifications API
app.get('/api/notifications', (req, res) => {
  try {
    const { userId } = req.query;
    let query = 'SELECT * FROM notifications ORDER BY createdAt DESC';
    let params: any[] = [];
    
    if (userId) {
      query = 'SELECT * FROM notifications WHERE toUserId = ? ORDER BY createdAt DESC';
      params = [userId];
    }
    
    const notifications = db.prepare(query).all(...params);
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

app.post('/api/notifications', (req, res) => {
  try {
    const { id, toUserId, fromUserId, type, message, relatedId, read, createdAt } = req.body;
    const stmt = db.prepare('INSERT INTO notifications (id, toUserId, fromUserId, type, message, relatedId, read, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    stmt.run(id, toUserId, fromUserId, type, message, relatedId, read ? 1 : 0, createdAt);
    res.status(201).json({ id, toUserId, fromUserId, type, message, relatedId, read, createdAt });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create notification' });
  }
});

app.patch('/api/notifications/:id/read', (req, res) => {
  try {
    const { id } = req.params;
    const stmt = db.prepare('UPDATE notifications SET read = 1 WHERE id = ?');
    stmt.run(id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

// Contact Logs API
app.get('/api/leads/:leadId/contact-logs', (req, res) => {
  try {
    const { leadId } = req.params;
    const logs = db.prepare('SELECT * FROM contact_logs WHERE leadId = ? ORDER BY createdAt DESC').all(leadId);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch contact logs' });
  }
});

app.post('/api/leads/:leadId/contact-logs', (req, res) => {
  try {
    const { leadId } = req.params;
    const { id, type, status, notes, createdAt } = req.body;
    const stmt = db.prepare('INSERT INTO contact_logs (id, leadId, type, status, notes, createdAt) VALUES (?, ?, ?, ?, ?, ?)');
    stmt.run(id, leadId, type, status, notes, createdAt);
    res.status(201).json({ id, leadId, type, status, notes, createdAt });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create contact log' });
  }
});

// Order Items API
app.get('/api/orders/:orderId/items', (req, res) => {
  try {
    const { orderId } = req.params;
    const items = db.prepare('SELECT * FROM order_items WHERE orderId = ?').all(orderId);
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch order items' });
  }
});

app.post('/api/orders/:orderId/items', (req, res) => {
  try {
    const { orderId } = req.params;
    const { id, productId, productName, quantity, unitPrice } = req.body;
    const stmt = db.prepare('INSERT INTO order_items (id, orderId, productId, productName, quantity, unitPrice) VALUES (?, ?, ?, ?, ?, ?)');
    stmt.run(id, orderId, productId, productName, quantity, unitPrice);
    res.status(201).json({ id, orderId, productId, productName, quantity, unitPrice });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create order item' });
  }
});

// Reports API
app.get('/api/reports', (req, res) => {
  try {
    const { sellerId, startDate, endDate } = req.query;
    
    let ordersQuery = 'SELECT * FROM orders WHERE 1=1';
    let ordersParams: any[] = [];
    
    if (sellerId) {
      ordersQuery += ' AND sellerId = ?';
      ordersParams.push(sellerId);
    }
    
    if (startDate) {
      ordersQuery += ' AND date >= ?';
      ordersParams.push(startDate);
    }
    
    if (endDate) {
      // Add 23:59:59 to include the whole end date
      ordersQuery += ' AND date <= ?';
      ordersParams.push(`${endDate}T23:59:59.999Z`);
    }
    
    const orders = db.prepare(ordersQuery).all(...ordersParams);
    
    // Fetch items for each order
    const ordersWithItems = orders.map((order: any) => {
      const items = db.prepare('SELECT * FROM order_items WHERE orderId = ?').all(order.id);
      return {
        ...order,
        isNewClient: Boolean(order.isNewClient),
        items
      };
    });

    // 1. Performance Data
    const users = db.prepare("SELECT * FROM users WHERE role = 'seller'").all();
    const goals = db.prepare("SELECT * FROM goals").all();
    
    const performanceData = users.map((seller: any) => {
      const sellerGoal = goals.find((g: any) => g.userId === seller.id)?.monthlyGoal || 1;
      const sellerSales = orders
        .filter((o: any) => o.sellerId === seller.id && o.status !== 'overdue')
        .reduce((acc: number, o: any) => acc + o.value, 0);
        
      return {
        id: seller.id,
        name: seller.name,
        Vendas: sellerSales,
        Meta: sellerGoal,
        Atingimento: (sellerSales / sellerGoal) * 100
      };
    });

    // 2. Brand Data
    const brandData = [
      { name: 'Purafor', value: orders.filter((o: any) => o.brand === 'purafor').reduce((acc: number, o: any) => acc + o.value, 0), color: '#22C55E' },
      { name: 'Reavita', value: orders.filter((o: any) => o.brand === 'reavita').reduce((acc: number, o: any) => acc + o.value, 0), color: '#F59E0B' },
      { name: 'Misto', value: orders.filter((o: any) => o.brand === 'mixed').reduce((acc: number, o: any) => acc + o.value, 0), color: '#38BDF8' },
    ];

    // 3. Top Products
    const productSales: Record<string, { name: string, sku: string, value: number, quantity: number }> = {};
    ordersWithItems.forEach((order: any) => {
      order.items.forEach((item: any) => {
        if (!productSales[item.productId]) {
          const product = db.prepare('SELECT sku FROM products WHERE id = ?').get(item.productId) as any;
          productSales[item.productId] = {
            name: item.productName,
            sku: product?.sku || 'N/A',
            value: 0,
            quantity: 0
          };
        }
        productSales[item.productId].value += (item.quantity * item.unitPrice);
        productSales[item.productId].quantity += item.quantity;
      });
    });
    
    const topProducts = Object.values(productSales)
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    // 4. Client Profile
    const clientData = [
      { name: 'Novos', value: orders.filter((o: any) => Boolean(o.isNewClient)).length, color: '#F59E0B' },
      { name: 'Carteira', value: orders.filter((o: any) => !Boolean(o.isNewClient)).length, color: '#171F1C' },
    ];

    const priceTableData = [
      { name: 'Azul', value: orders.filter((o: any) => o.priceTable === 'blue').reduce((acc: number, o: any) => acc + o.value, 0), color: '#3b82f6' },
      { name: 'Verde', value: orders.filter((o: any) => o.priceTable === 'green').reduce((acc: number, o: any) => acc + o.value, 0), color: '#22c55e' },
      { name: 'Preta', value: orders.filter((o: any) => o.priceTable === 'black').reduce((acc: number, o: any) => acc + o.value, 0), color: '#6b7280' },
    ];

    const paymentData = [
      { name: 'À Vista', value: orders.filter((o: any) => o.paymentType === 'cash').reduce((acc: number, o: any) => acc + o.value, 0), color: '#22C55E' },
      { name: 'A Prazo', value: orders.filter((o: any) => o.paymentType === 'installment').reduce((acc: number, o: any) => acc + o.value, 0), color: '#F59E0B' },
    ];

    // 5. Financial Data
    let financialQuery = 'SELECT * FROM financial_records WHERE 1=1';
    let financialParams: any[] = [];
    
    if (startDate) {
      financialQuery += ' AND date >= ?';
      financialParams.push(startDate);
    }
    
    if (endDate) {
      financialQuery += ' AND date <= ?';
      financialParams.push(`${endDate}T23:59:59.999Z`);
    }
    
    const financialRecords = db.prepare(financialQuery).all(...financialParams);
    const financialData = [
      { 
        name: 'Período Selecionado', 
        Faturamento: financialRecords.filter((f: any) => f.type === 'billing').reduce((acc: number, f: any) => acc + f.value, 0),
        ATR: financialRecords.filter((f: any) => f.type === 'atr').reduce((acc: number, f: any) => acc + f.value, 0)
      }
    ];

    // 6. Leads Data
    let leadsQuery = 'SELECT * FROM leads WHERE 1=1';
    let leadsParams: any[] = [];
    
    if (sellerId) {
      leadsQuery += ' AND sellerId = ?';
      leadsParams.push(sellerId);
    }
    
    if (startDate) {
      leadsQuery += ' AND createdAt >= ?';
      leadsParams.push(startDate);
    }
    
    if (endDate) {
      leadsQuery += ' AND createdAt <= ?';
      leadsParams.push(`${endDate}T23:59:59.999Z`);
    }
    
    const leads = db.prepare(leadsQuery).all(...leadsParams);
    
    const leadsByStage = [
      { name: 'Novo', value: leads.filter((l: any) => l.stage === 'new').length, color: '#3b82f6' },
      { name: 'Negociação', value: leads.filter((l: any) => l.stage === 'negotiation').length, color: '#F59E0B' },
      { name: 'Ganho', value: leads.filter((l: any) => l.stage === 'won').length, color: '#22C55E' },
      { name: 'Perdido', value: leads.filter((l: any) => l.stage === 'lost').length, color: '#EF4444' },
    ];
    
    const leadsByType = [
      { name: 'Lojista', value: leads.filter((l: any) => l.type === 'lojista').length, color: '#8b5cf6' },
      { name: 'Academia', value: leads.filter((l: any) => l.type === 'academia').length, color: '#ec4899' },
      { name: 'Nutricionista', value: leads.filter((l: any) => l.type === 'nutricionista').length, color: '#14b8a6' },
      { name: 'Outros', value: leads.filter((l: any) => l.type === 'outros').length, color: '#6b7280' },
    ];
    
    const totalLeads = leads.length;
    const wonLeads = leads.filter((l: any) => l.stage === 'won').length;
    const conversionRate = totalLeads > 0 ? (wonLeads / totalLeads) * 100 : 0;

    res.json({
      performanceData,
      brandData,
      topProducts,
      clientData,
      priceTableData,
      paymentData,
      financialData,
      leadsByStage,
      leadsByType,
      conversionRate
    });
  } catch (error) {
    console.error("Reports API Error:", error);
    res.status(500).json({ error: 'Failed to generate reports' });
  }
});

// Start Server
async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    app.use(express.static('dist'));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
