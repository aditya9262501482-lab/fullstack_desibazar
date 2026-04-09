/**
 * DesiBazar - Full Backend Server
 * Node.js + Express + SQLite + JWT + bcrypt
 */

const express  = require('express');
const sqlite3  = require('sqlite3').verbose();
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const cors     = require('cors');
const path     = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'desibazar-super-secret-key-2024';

// ─── Shop Config ───────────────────────────────────────────────────
const SHOP = { lat:25.983057, lng: 85.437434 };   // change to your shop location
const FREE_KM     = 3;
const RATE_PER_KM = 10;

// ─── Middleware ─────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── Database ───────────────────────────────────────────────────────
const db = new sqlite3.Database('./desibazar.db', err => {
  if (err) { console.error('❌ DB Error:', err.message); process.exit(1); }
  console.log('✅ SQLite database connected');
});

// Promise wrappers
const dbRun = (sql, p = []) => new Promise((res, rej) =>
  db.run(sql, p, function (e) { if (e) rej(e); else res(this); }));
const dbGet = (sql, p = []) => new Promise((res, rej) =>
  db.get(sql, p, (e, row) => { if (e) rej(e); else res(row); }));
const dbAll = (sql, p = []) => new Promise((res, rej) =>
  db.all(sql, p, (e, rows) => { if (e) rej(e); else res(rows); }));

// ─── DB Init ─────────────────────────────────────────────────────────
async function initDB() {
  await dbRun(`CREATE TABLE IF NOT EXISTS users (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    email       TEXT UNIQUE NOT NULL,
    password    TEXT NOT NULL,
    phone       TEXT DEFAULT '',
    role        TEXT DEFAULT 'user',
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await dbRun(`CREATE TABLE IF NOT EXISTS products (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    price       REAL NOT NULL,
    discount    INTEGER DEFAULT 0,
    category    TEXT NOT NULL,
    stock       INTEGER DEFAULT 0,
    description TEXT DEFAULT '',
    image_url   TEXT NOT NULL,
    is_active   INTEGER DEFAULT 1,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await dbRun(`CREATE TABLE IF NOT EXISTS orders (
    id              TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL,
    user_name       TEXT NOT NULL,
    user_email      TEXT NOT NULL,
    items           TEXT NOT NULL,
    subtotal        REAL NOT NULL,
    delivery_fee    REAL DEFAULT 0,
    total           REAL NOT NULL,
    addr_name       TEXT,
    addr_phone      TEXT,
    addr_street     TEXT,
    addr_city       TEXT,
    addr_pincode    TEXT,
    distance        REAL,
    payment_method  TEXT DEFAULT 'cod',
    payment_ref     TEXT DEFAULT '',
    status          INTEGER DEFAULT 0,
    placed_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // Seed admin
  const admin = await dbGet('SELECT id FROM users WHERE email = ?', ['admin@desibazar.com']);
  if (!admin) {
    const hash = await bcrypt.hash('Admin@123', 10);
    await dbRun('INSERT INTO users (id, name, email, password, role) VALUES (?,?,?,?,?)',
      ['admin-001', 'Admin', 'admin@desibazar.com', hash, 'admin']);
    console.log('✅ Admin seeded  →  admin@desibazar.com / Admin@123');
  }

  // Seed products
  const { c } = await dbGet('SELECT COUNT(*) as c FROM products');
  if (c === 0) {
    const prods = [
      ['p1','Basmati Rice 5kg',450,10,'Grocery',50,'Premium extra-long grain basmati rice, aged 2 years for perfect aroma','https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&h=400&fit=crop'],
      ['p2','Toor Dal 1kg',150,5,'Grocery',100,'Fresh premium yellow toor dal, rich in protein and fibre','https://images.unsplash.com/photo-1585631540699-d2c87e1dde26?w=600&h=400&fit=crop'],
      ['p3','Amul Butter 500g',280,0,'Dairy',30,'Pure creamy pasteurised butter from Amul — India\'s favourite','https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=600&h=400&fit=crop'],
      ['p4','Fresh Mango 1kg',120,15,'Fruits',80,'Sweet Alphonso mangoes, freshly harvested from Ratnagiri','https://images.unsplash.com/photo-1553279768-865429fa0078?w=600&h=400&fit=crop'],
      ['p5','Wheat Flour 10kg',380,8,'Grocery',60,'Fine whole wheat atta, perfect for soft rotis and parathas','https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=600&h=400&fit=crop'],
      ['p6','Fresh Tomatoes 1kg',40,0,'Vegetables',200,'Farm-fresh red tomatoes, plump and juicy','https://images.unsplash.com/photo-1546470427-e26264be0b0d?w=600&h=400&fit=crop'],
      ['p7','Onions 2kg',60,0,'Vegetables',150,'Red onions, freshly sourced from Nashik farms','https://images.unsplash.com/photo-1620200423727-8127f75d7f53?w=600&h=400&fit=crop'],
      ['p8','Paneer 200g',90,5,'Dairy',40,'Soft and fresh cottage cheese, made daily in-house','https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600&h=400&fit=crop'],
      ['p9','Mustard Oil 1L',195,0,'Grocery',70,'Pure cold-pressed kachi ghani mustard oil','https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=600&h=400&fit=crop'],
      ['p10','Green Chillies 250g',25,0,'Vegetables',120,'Fresh spicy green chillies for your curries','https://images.unsplash.com/photo-1583119022894-919a68a3d0e3?w=600&h=400&fit=crop'],
      ['p11','Amul Milk 1L',62,0,'Dairy',90,'Full cream fresh pasteurised milk — daily fresh','https://images.unsplash.com/photo-1550583724-b2692b85b150?w=600&h=400&fit=crop'],
      ['p12','Banana 1 dozen',48,0,'Fruits',110,'Ripe yellow Cavendish bananas, rich in potassium','https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=600&h=400&fit=crop'],
      ['p13','Aashirvaad Atta 5kg',240,5,'Grocery',45,'Premium MP chakki fresh atta for daily rotis','https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=600&h=400&fit=crop'],
      ['p14','Curd 500g',45,0,'Dairy',60,'Fresh set curd, thick and creamy','https://images.unsplash.com/photo-1488477181946-6428a0291777?w=600&h=400&fit=crop'],
      ['p15','Potato 2kg',50,0,'Vegetables',180,'Fresh potatoes, versatile for all recipes','https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=600&h=400&fit=crop'],
      ['p16','Apple 1kg',180,10,'Fruits',65,'Crisp Himachal Pradesh red apples','https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=600&h=400&fit=crop'],
    ];
    for (const p of prods) {
      await dbRun('INSERT INTO products (id,name,price,discount,category,stock,description,image_url) VALUES (?,?,?,?,?,?,?,?)', p);
    }
    console.log('✅ Sample products seeded');
  }
}

// ─── Helpers ────────────────────────────────────────────────────────
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fp  = (price, disc) => Math.round(price * (1 - (disc || 0) / 100));
const haversine = (la1, lo1, la2, lo2) => {
  const R = 6371, r = x => x * Math.PI / 180;
  const a = Math.sin(r(la2 - la1) / 2) ** 2 + Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(r(lo2 - lo1) / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
const delivFee = d => d <= FREE_KM ? 0 : Math.ceil((d - FREE_KM) * RATE_PER_KM);

// ─── Auth Middleware ─────────────────────────────────────────────────
const auth = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token required' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Invalid or expired token' }); }
};
const adminOnly = (req, res, next) =>
  req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'Admin access required' });

// ══════════════════════════════════════════════════════════════
//  AUTH ROUTES
// ══════════════════════════════════════════════════════════════
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'Name, email, and password are required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

    if (await dbGet('SELECT id FROM users WHERE email = ?', [email]))
      return res.status(400).json({ error: 'Email already registered' });

    const hash = await bcrypt.hash(password, 10);
    const id   = uid();
    await dbRun('INSERT INTO users (id,name,email,password,phone) VALUES (?,?,?,?,?)',
      [id, name.trim(), email.toLowerCase().trim(), hash, phone || '']);

    const token = jwt.sign({ id, name, email: email.toLowerCase(), role: 'user' }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id, name, email: email.toLowerCase(), role: 'user' } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await dbGet('SELECT * FROM users WHERE email = ?', [email?.toLowerCase().trim()]);
    if (!user || !(await bcrypt.compare(password, user.password)))
      return res.status(400).json({ error: 'Invalid email or password' });

    const payload = { id: user.id, name: user.name, email: user.email, role: user.role };
    const token   = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: payload });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/auth/me', auth, async (req, res) => {
  const user = await dbGet('SELECT id,name,email,role,phone,created_at FROM users WHERE id=?', [req.user.id]);
  res.json(user);
});

// ══════════════════════════════════════════════════════════════
//  PRODUCT ROUTES
// ══════════════════════════════════════════════════════════════
app.get('/api/products', async (req, res) => {
  try {
    const { category, search, sort } = req.query;
    let sql    = 'SELECT * FROM products WHERE is_active=1';
    const params = [];
    if (category && category !== 'All') { sql += ' AND category=?'; params.push(category); }
    if (search)  { sql += ' AND name LIKE ?'; params.push(`%${search}%`); }
    if      (sort === 'low')      sql += ' ORDER BY price ASC';
    else if (sort === 'high')     sql += ' ORDER BY price DESC';
    else if (sort === 'discount') sql += ' ORDER BY discount DESC';
    else                          sql += ' ORDER BY created_at DESC';
    res.json(await dbAll(sql, params));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/products/categories', async (_req, res) => {
  const rows = await dbAll('SELECT DISTINCT category FROM products WHERE is_active=1 ORDER BY category');
  res.json(rows.map(r => r.category));
});

app.get('/api/products/:id', async (req, res) => {
  const prod = await dbGet('SELECT * FROM products WHERE id=? AND is_active=1', [req.params.id]);
  prod ? res.json(prod) : res.status(404).json({ error: 'Product not found' });
});

app.post('/api/products', auth, adminOnly, async (req, res) => {
  try {
    const { name, price, discount, category, stock, description, image_url } = req.body;
    if (!name || !price || !image_url || !category)
      return res.status(400).json({ error: 'Name, price, category, and image URL are required' });
    const id = uid();
    await dbRun('INSERT INTO products (id,name,price,discount,category,stock,description,image_url) VALUES (?,?,?,?,?,?,?,?)',
      [id, name.trim(), +price, +discount || 0, category, +stock || 0, description || '', image_url.trim()]);
    res.json(await dbGet('SELECT * FROM products WHERE id=?', [id]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/products/:id', auth, adminOnly, async (req, res) => {
  try {
    const { name, price, discount, category, stock, description, image_url } = req.body;
    await dbRun(`UPDATE products SET name=?,price=?,discount=?,category=?,stock=?,description=?,image_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
      [name.trim(), +price, +discount || 0, category, +stock || 0, description || '', image_url.trim(), req.params.id]);
    res.json(await dbGet('SELECT * FROM products WHERE id=?', [req.params.id]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/products/:id', auth, adminOnly, async (req, res) => {
  await dbRun('UPDATE products SET is_active=0 WHERE id=?', [req.params.id]);
  res.json({ success: true });
});

// ══════════════════════════════════════════════════════════════
//  DELIVERY CALCULATION
// ══════════════════════════════════════════════════════════════
app.post('/api/delivery/calculate', (req, res) => {
  const { lat, lng } = req.body;
  if (!lat || !lng) return res.json({ distance: null, fee: 40, free: false, message: 'Location not provided — flat ₹40 applied' });
  const distance = parseFloat(haversine(SHOP.lat, SHOP.lng, +lat, +lng).toFixed(2));
  const fee      = delivFee(distance);
  res.json({ distance, fee, free: distance <= FREE_KM });
});

// ══════════════════════════════════════════════════════════════
//  ORDER ROUTES
// ══════════════════════════════════════════════════════════════
app.post('/api/orders', auth, async (req, res) => {
  try {
    const { items, address, distance, delivery_fee, payment_method, payment_ref } = req.body;
    if (!items?.length || !address) return res.status(400).json({ error: 'Items and address are required' });

    let subtotal = 0;
    const enriched = [];
    for (const item of items) {
      const prod = await dbGet('SELECT * FROM products WHERE id=? AND is_active=1', [item.id]);
      if (!prod) return res.status(400).json({ error: `Product not found: ${item.id}` });
      if (prod.stock < item.qty) return res.status(400).json({ error: `Not enough stock for: ${prod.name}` });
      const unitPrice = fp(prod.price, prod.discount);
      subtotal += unitPrice * item.qty;
      enriched.push({ id: prod.id, name: prod.name, image_url: prod.image_url, price: prod.price, discount: prod.discount, unit_price: unitPrice, qty: item.qty });
    }

    const fee   = +delivery_fee || 0;
    const total = subtotal + fee;
    const id    = uid();

    await dbRun(`INSERT INTO orders (id,user_id,user_name,user_email,items,subtotal,delivery_fee,total,
      addr_name,addr_phone,addr_street,addr_city,addr_pincode,distance,payment_method,payment_ref)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, req.user.id, req.user.name, req.user.email, JSON.stringify(enriched),
       subtotal, fee, total,
       address.name, address.phone, address.street, address.city, address.pincode,
       distance || null, payment_method || 'cod', payment_ref || '']);

    // Reduce stock
    for (const item of items)
      await dbRun('UPDATE products SET stock=MAX(0,stock-?) WHERE id=?', [item.qty, item.id]);

    const order = await dbGet('SELECT * FROM orders WHERE id=?', [id]);
    res.json({ ...order, items: JSON.parse(order.items) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/orders', auth, async (req, res) => {
  try {
    const sql  = req.user.role === 'admin'
      ? 'SELECT * FROM orders ORDER BY placed_at DESC'
      : 'SELECT * FROM orders WHERE user_id=? ORDER BY placed_at DESC';
    const rows = req.user.role === 'admin'
      ? await dbAll(sql)
      : await dbAll(sql, [req.user.id]);
    res.json(rows.map(o => ({ ...o, items: JSON.parse(o.items) })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/orders/:id', auth, async (req, res) => {
  try {
    const order = await dbGet('SELECT * FROM orders WHERE id=?', [req.params.id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (req.user.role !== 'admin' && order.user_id !== req.user.id)
      return res.status(403).json({ error: 'Forbidden' });
    res.json({ ...order, items: JSON.parse(order.items) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/orders/:id/status', auth, adminOnly, async (req, res) => {
  try {
    const { status } = req.body;
    await dbRun('UPDATE orders SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?', [+status, req.params.id]);
    const order = await dbGet('SELECT * FROM orders WHERE id=?', [req.params.id]);
    res.json({ ...order, items: JSON.parse(order.items) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ══════════════════════════════════════════════════════════════
//  ADMIN STATS
// ══════════════════════════════════════════════════════════════
app.get('/api/admin/stats', auth, adminOnly, async (_req, res) => {
  try {
    const [products, orders, revenue, lowStock, delivered, users] = await Promise.all([
      dbGet('SELECT COUNT(*) c FROM products WHERE is_active=1'),
      dbGet('SELECT COUNT(*) c FROM orders'),
      dbGet('SELECT COALESCE(SUM(total),0) s FROM orders'),
      dbGet('SELECT COUNT(*) c FROM products WHERE stock<10 AND is_active=1'),
      dbGet('SELECT COUNT(*) c FROM orders WHERE status=4'),
      dbGet('SELECT COUNT(*) c FROM users WHERE role="user"'),
    ]);
    res.json({ products: products.c, orders: orders.c, revenue: revenue.s, lowStock: lowStock.c, delivered: delivered.c, users: users.c });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/admin/users', auth, adminOnly, async (_req, res) => {
  const rows = await dbAll('SELECT id,name,email,phone,role,created_at FROM users ORDER BY created_at DESC');
  res.json(rows);
});

// ─── Catch-all → serve frontend ───────────────────────────────
app.get('*', (_req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'index.html')));

// ─── Start ────────────────────────────────────────────────────
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🛒  DesiBazar is running!`);
    console.log(`   → http://localhost:${PORT}`);
    console.log(`   Admin: admin@desibazar.com / Admin@123\n`);
  });
}).catch(err => { console.error('Init failed:', err); process.exit(1); });
