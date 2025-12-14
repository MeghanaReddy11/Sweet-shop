import express, { Request, Response, NextFunction } from 'express';
import mongoose, {
  Schema,
  Document,
  JwtPayload,
  FilterQuery,
} from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

dotenv.config();

const app = express();
app.use(express.json());
app.use(cors());

// --------------------
// TYPES
// --------------------

interface AuthRequest extends Request {
  user?: JwtPayload & { role: 'admin' | 'customer' };
}

// --------------------
// DATABASE MODELS
// --------------------

// Sweet Model
interface ISweet extends Document {
  name: string;
  category: string;
  price: number;
  quantity: number;
}

const SweetSchema = new Schema<ISweet>({
  name: { type: String, required: true },
  category: { type: String, required: true },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, default: 0 },
});

const Sweet = mongoose.model<ISweet>('Sweet', SweetSchema);

// User Model
interface IUser extends Document {
  email: string;
  passwordHash: string;
  role: 'admin' | 'customer';
}

const UserSchema = new Schema<IUser>({
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'customer'], default: 'customer' },
});

const User = mongoose.model<IUser>('User', UserSchema);

// --------------------
// MIDDLEWARE
// --------------------

const auth = (req: AuthRequest, res: Response, next: NextFunction) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({ message: 'Access denied' });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'secret'
    ) as JwtPayload & { role: 'admin' | 'customer' };

    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

const adminOnly = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
};

// --------------------
// AUTH ROUTES
// --------------------

app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const { email, password, role } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = new User({
      email,
      passwordHash,
      role: role === 'admin' ? 'admin' : 'customer', // safety
    });

    await user.save();
    res.status(201).json({ message: 'User registered' });
  } catch {
    res.status(400).json({ message: 'Registration failed' });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });
  if (!user) {
    return res.status(400).json({ message: 'Invalid credentials' });
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    return res.status(400).json({ message: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET || 'secret',
    { expiresIn: '1h' }
  );

  res.json({ token, role: user.role });
});

// --------------------
// SWEETS ROUTES
// --------------------

app.get('/api/sweets', auth, async (_req, res) => {
  const sweets = await Sweet.find();
  res.json(sweets);
});

/**
 * 🔍 SEARCH SWEETS (FIXED $or TYPE ISSUE)
 */
app.get('/api/sweets/search', auth, async (req, res) => {
  const { query } = req.query;

  if (!query) {
    return res.status(400).json({ message: 'Search query required' });
  }

  const filter: FilterQuery<ISweet> = {
    $or: [
      { name: { $regex: query as string, $options: 'i' } },
      { category: { $regex: query as string, $options: 'i' } },
    ],
  };

  const sweets = await Sweet.find(filter);
  res.json(sweets);
});

app.post('/api/sweets', auth, adminOnly, async (req, res) => {
  const sweet = new Sweet(req.body);
  await sweet.save();
  res.status(201).json(sweet);
});

app.put('/api/sweets/:id', auth, adminOnly, async (req, res) => {
  const updated = await Sweet.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
  });
  res.json(updated);
});

app.delete('/api/sweets/:id', auth, adminOnly, async (req, res) => {
  await Sweet.findByIdAndDelete(req.params.id);
  res.json({ message: 'Sweet deleted' });
});

// --------------------
// INVENTORY ROUTES
// --------------------

app.post('/api/sweets/:id/purchase', auth, async (req, res) => {
  const sweet = await Sweet.findById(req.params.id);

  if (!sweet) return res.status(404).json({ message: 'Sweet not found' });
  if (sweet.quantity <= 0)
    return res.status(400).json({ message: 'Out of stock' });

  sweet.quantity -= 1;
  await sweet.save();

  res.json({ message: 'Purchase successful', sweet });
});

app.post('/api/sweets/:id/restock', auth, adminOnly, async (req, res) => {
  const { amount } = req.body;

  if (!amount || amount <= 0) {
    return res.status(400).json({ message: 'Invalid restock amount' });
  }

  const sweet = await Sweet.findById(req.params.id);
  if (!sweet) return res.status(404).json({ message: 'Sweet not found' });

  sweet.quantity += amount;
  await sweet.save();

  res.json({ message: 'Restock successful', sweet });
});

// --------------------
// SERVER
// --------------------

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI || 'mongodb://localhost:27017/sweetshop')
  .then(() => {
    app.listen(PORT, () =>
      console.log(`✅ Server running on port ${PORT}`)
    );
  })
  .catch(console.error);

export default app;
