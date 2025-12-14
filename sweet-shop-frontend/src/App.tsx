import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useNavigate,
} from 'react-router-dom';
import './App.css';

const API_URL = 'http://localhost:5000/api';

interface Sweet {
  _id: string;
  name: string;
  category: string;
  price: number;
  quantity: number;
}

/* ---------------- LOGIN ---------------- */

const Login = ({ setToken, setRole }: any) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_URL}/auth/login`, {
        email,
        password,
      });
      setToken(res.data.token);
      setRole(res.data.role);
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('role', res.data.role);
      navigate('/');
    } catch {
      alert('Login failed');
    }
  };

  return (
    <div className="login-container">
      <form className="login-box" onSubmit={handleLogin}>
        <h2>Sweet Shop Login</h2>
        <input placeholder="Email" onChange={e => setEmail(e.target.value)} />
        <input
          type="password"
          placeholder="Password"
          onChange={e => setPassword(e.target.value)}
        />
        <button>Login</button>
      </form>
    </div>
  );
};

/* ---------------- DASHBOARD ---------------- */

const Dashboard = ({ token, role }: any) => {
  const [sweets, setSweets] = useState<Sweet[]>([]);
  const [search, setSearch] = useState('');
  const [newSweet, setNewSweet] = useState({
    name: '',
    category: '',
    price: 0,
    quantity: 0,
  });

  useEffect(() => {
    fetchSweets();
  }, [search]);

  const fetchSweets = async () => {
    const endpoint = search
      ? `/sweets/search?query=${search}`
      : '/sweets';

    const res = await axios.get(`${API_URL}${endpoint}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setSweets(res.data);
  };

  const buySweet = async (id: string) => {
    await axios.post(
      `${API_URL}/sweets/${id}/purchase`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    fetchSweets();
  };

  const addSweet = async (e: React.FormEvent) => {
    e.preventDefault();
    await axios.post(`${API_URL}/sweets`, newSweet, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setNewSweet({ name: '', category: '', price: 0, quantity: 0 });
    fetchSweets();
  };

  const deleteSweet = async (id: string) => {
    if (!window.confirm('Delete sweet?')) return;
    await axios.delete(`${API_URL}/sweets/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    fetchSweets();
  };

  return (
    <div className="dashboard">
      <header>
        <h1>🍬 Sweet Shop</h1>
        <button onClick={() => { localStorage.clear(); window.location.reload(); }}>
          Logout
        </button>
      </header>

      <input
        className="search"
        placeholder="Search sweets..."
        value={search}
        onChange={e => setSearch(e.target.value)}
      />

      {role === 'admin' && (
        <form className="admin-form" onSubmit={addSweet}>
          <h3>Add Sweet</h3>
          <input placeholder="Name" onChange={e => setNewSweet({ ...newSweet, name: e.target.value })} />
          <input placeholder="Category" onChange={e => setNewSweet({ ...newSweet, category: e.target.value })} />
          <input type="number" placeholder="Price" onChange={e => setNewSweet({ ...newSweet, price: +e.target.value })} />
          <input type="number" placeholder="Quantity" onChange={e => setNewSweet({ ...newSweet, quantity: +e.target.value })} />
          <button>Add</button>
        </form>
      )}

      <div className="grid">
        {sweets.map(sweet => (
          <div key={sweet._id} className="card">
            <h2>{sweet.name}</h2>
            <p>{sweet.category}</p>
            <p className={`stock ${sweet.quantity > 0 ? 'in' : 'out'}`}>
              {sweet.quantity > 0 ? `${sweet.quantity} in stock` : 'Sold out'}
            </p>
            <p className="price">₹{sweet.price}</p>

            <button
              disabled={sweet.quantity === 0}
              onClick={() => buySweet(sweet._id)}
            >
              Purchase
            </button>

            {role === 'admin' && (
              <button className="delete" onClick={() => deleteSweet(sweet._id)}>
                Delete
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- APP ---------------- */

function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [role, setRole] = useState(localStorage.getItem('role'));

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login setToken={setToken} setRole={setRole} />} />
        <Route path="/" element={token ? <Dashboard token={token} role={role} /> : <Navigate to="/login" />} />
      </Routes>
    </Router>
  );
}

export default App;
