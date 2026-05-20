
import React, { useState, useEffect, useRef } from 'react';
import { 
  ShoppingBag, User, Menu, X, Upload, LogOut, LogIn,
  ChevronLeft, ShieldCheck, CreditCard, Image as ImageIcon, CheckCircle
} from 'lucide-react';

// --- FIREBASE IMPORTS ---
import { initializeApp } from 'firebase/app';
import { 
  getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut
} from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, onSnapshot, addDoc, deleteDoc, getDoc } from 'firebase/firestore';

// --- FIREBASE SETUP ---
const localFirebaseConfig = {
  apiKey:import.meta.env.VITE_API_KEY,
  authDomain:import.meta.env.VITE_AUTH_DOMAIN,
  projectId:import.meta.env.VITE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_MESSAGING_SENDER_ID,
  appId:import.meta.env.VITE_APP_ID,
  measurementId:import.meta.env.VITE_MEASUREMENT_ID
};
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : localFirebaseConfig;
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// FIXED: Sanitize appId to ensure it never contains slashes which break Firestore paths
const appId = typeof __app_id !== 'undefined' ? String(__app_id).replace(/[^a-zA-Z0-9_-]/g, '-') : 'swarna-virasat-local';

// --- INITIAL DATA ---
const initialProducts = [
  { id: 1, name: "Bronze Nataraja & Parvati", price: 45000, category: "Sculpture", image: "7.jpg", description: "Exquisite bronze statues depicting Lord Shiva as Nataraja alongside Goddess Parvati, crafted using the ancient lost-wax casting technique. A true centerpiece of spiritual artistry." },
  { id: 2, name: "Royal Silver Elephant", price: 12500, category: "Metalwork", image: "33.jpg", description: "Intricately carved silver elephant figurine, showcasing traditional royal Rajasthani metalwork and floral motifs." },
  { id: 3, name: "Antique Ivory-style Combs", price: 8900, category: "Accessories", image: "45.jpg", description: "A collection of beautifully carved antique combs and a handheld mirror adorned with traditional mythological motifs." },
  { id: 4, name: "Kundan Gold Maang Tikka", price: 35000, category: "Jewelry", image: "e.jpg", description: "Authentic Kundan gold headpiece featuring delicate pearl drops, leaf motifs, and traditional uncut gemstone setting." },
  { id: 5, name: "Warrior Princess Canvas", price: 24000, category: "Painting", image: "3.jpg", description: "A stunning realistic oil painting of a fierce ancient Indian warrior princess in the forest, wielding a sword adorned with garlands." },
  { id: 6, name: "Village Women Tapestry", price: 15000, category: "Painting", image: "download.jpg", description: "Classic style painting depicting the graceful everyday life of women in a serene rural landscape." },
  { id: 7, name: "Ramayana Forest Scene", price: 32000, category: "Painting", image: "images.jpg", description: "Historical depiction of Lord Rama, Sita, and Lakshmana in the Dandaka forest with the Vanara sena. A masterclass in classical storytelling." },
  { id: 8, name: "Maiden Plucking Flowers", price: 18000, category: "Painting", image: "images2.jpg", description: "A beautiful artwork inspired by Raja Ravi Varma, showing a graceful woman in a yellow sari plucking flowers near a stream." },
  { id: 9, name: "Contemporary Folk Portrait", price: 9500, category: "Painting", image: "images3.jpg", description: "Modern take on traditional Indian portraiture featuring two women with intricate jewelry, bindi, and traditional attire." },
  { id: 10, name: "Golden Elephant Tapestry", price: 4000, category: "Textile", image: "2.jpg", description: "Rich seamless pattern print featuring majestic royal elephants and lotus flowers in gold over a deep black background." }
];

export default function App() {
  console.log("Firebase Key Loaded:", import.meta.env.VITE_API_KEY);
  const [currentView, setCurrentView] = useState('home');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Data States
  const [authUser, setAuthUser] = useState(null);
  const [appUserProfile, setAppUserProfile] = useState(null); 
  const [products, setProducts] = useState(initialProducts); // PRE-LOADED to guarantee art shows up!
  const [cart, setCart] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const hasSeeded = useRef(false);

  // --- FIREBASE AUTHENTICATION INITIALIZATION ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          // Fallback for preview env, local users will use the Email/Password form
          await signInAnonymously(auth).catch(() => console.log("Anonymous auth not enabled, waiting for manual login."));
        }
      } catch (err) {
        console.log("Auth init skipped:", err.message);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
    });
    return () => unsubscribe();
  }, []);

  // --- FIREBASE DATA SYNC ---
  useEffect(() => {
    // 2. Sync Global Products - We sync this regardless of authentication status so visitors can view products.
    // However, if permissions fail, we just keep the initial pre-loaded products and log a warning.
    const productsRef = collection(db, 'artifacts', appId, 'public', 'data', 'products');
    const unsubProducts = onSnapshot(productsRef, (snapshot) => {
      if (snapshot.empty && !hasSeeded.current) {
        hasSeeded.current = true;
        // Attempt to seed, but swallow permission errors as this is common in restricted environments
        initialProducts.forEach(p => {
           addDoc(productsRef, p).catch(e => console.warn("Seed skipped due to permissions."));
        });
      } else if (!snapshot.empty) {
        const loadedProducts = [];
        const seenNames = new Set(); 
        
        snapshot.forEach(docSnap => {
          const data = docSnap.data();
          const uniqueKey = data.name ? data.name.trim().toLowerCase() : docSnap.id;
          if (!seenNames.has(uniqueKey)) {
            seenNames.add(uniqueKey);
            loadedProducts.push({ _dbId: docSnap.id, ...data });
          }
        });
        
        loadedProducts.sort((a, b) => (b.id || 0) - (a.id || 0));
        setProducts(loadedProducts);
      }
    }, (err) => {
        console.error("Products sync error (usually rules):", err);
        // We fallback to local memory state so the app doesn't break
    });

    if (!authUser) {
      setAppUserProfile(null);
      setCart([]);
      return () => { unsubProducts(); };
    }

    // 1. Sync User Profile
    const profileRef = doc(db, 'artifacts', appId, 'users', authUser.uid, 'profile', 'data');
    const unsubProfile = onSnapshot(profileRef, (docSnap) => {
      if (docSnap.exists()) {
        setAppUserProfile(docSnap.data());
      } else if (!authUser.isAnonymous) {
        setAppUserProfile({
          name: 'Honored Guest',
          email: authUser.email || '',
          phone: '',
          address: '',
          joinDate: new Date().toLocaleDateString()
        });
      }
    }, (err) => {
      console.error("Profile sync error:", err);
      // Suppress the UI error message so it doesn't alarm the user if they are just browsing
      setAppUserProfile({
        name: 'Guest',
        email: authUser.email || '',
        phone: '',
        address: '',
        joinDate: 'N/A'
      });
    });

    // 3. Sync User Cart
    const cartRef = collection(db, 'artifacts', appId, 'users', authUser.uid, 'cart');
    const unsubCart = onSnapshot(cartRef, (snapshot) => {
      const loadedCart = [];
      snapshot.forEach(docSnap => loadedCart.push({ ...docSnap.data(), cartDocId: docSnap.id }));
      setCart(loadedCart);
    }, (err) => console.error("Cart sync error:", err));

    return () => {
      unsubProfile();
      unsubProducts();
      unsubCart();
    };
  }, [authUser]);

  // --- HELPERS ---
  const formatPrice = (price) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(price);

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  };

  const navigate = (view, data = null) => {
    if (data) setSelectedProduct(data);
    setCurrentView(view);
    setIsMobileMenuOpen(false);
    window.scrollTo(0, 0);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setAppUserProfile(null);
      setCart([]);
      navigate('home');
      showToast("You have securely left the Royal Court.");
    } catch (error) {
      showToast("Logout failed: " + error.message);
    }
  };

  // Instant auth check that doesn't wait for Firestore database
  const isLoggedIn = authUser && !authUser.isAnonymous;

  // --- ACTIONS ---
  const addToCart = async (product) => {
    if (!isLoggedIn) {
      showToast("Please register or login to add to your treasury.");
      navigate('login');
      return;
    }
    
    try {
      const cartRef = collection(db, 'artifacts', appId, 'users', authUser.uid, 'cart');
      await addDoc(cartRef, product);
      showToast(`${product.name} added to your treasury!`);
    } catch (err) {
      console.error(err);
      // Fallback behavior if database rules block adding to cart - add it to local memory so UI works
      setCart(prev => [...prev, { ...product, cartDocId: Date.now().toString() }]);
      showToast(`${product.name} added to local treasury (Database offline).`);
    }
  };

  const removeFromCart = async (cartItemId) => {
    if (!authUser || !cartItemId) return;
    try {
      const itemRef = doc(db, 'artifacts', appId, 'users', authUser.uid, 'cart', cartItemId);
      await deleteDoc(itemRef);
      showToast("Artifact removed from treasury.");
    } catch (err) {
      console.error(err);
      // Fallback
      setCart(prev => prev.filter(item => item.cartDocId !== cartItemId));
      showToast("Artifact removed locally.");
    }
  };

  const clearCart = async () => {
    if (!authUser) return;
    for (const item of cart) {
      try {
        const itemRef = doc(db, 'artifacts', appId, 'users', authUser.uid, 'cart', item.cartDocId);
        await deleteDoc(itemRef);
      } catch (err) {
        console.error("Clear cart error:", err);
      }
    }
    setCart([]); // Ensure local state clears
  };

  // --- COMPONENTS ---

  const Toast = () => {
    if (!toast) return null;
    return (
      <div className="fixed bottom-6 right-6 z-50 bg-stone-900 border border-amber-500 p-4 shadow-[0_0_20px_rgba(217,119,6,0.3)] flex items-center gap-3 animate-fade-in max-w-sm">
        <CheckCircle className="text-amber-500 flex-shrink-0" size={20} />
        <p className="text-amber-100 font-serif text-sm">{toast}</p>
      </div>
    );
  };

  const Navbar = () => (
    <nav className="bg-stone-950/90 backdrop-blur-sm border-b border-amber-900/30 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-20 items-center">
          
          {/* Logo updated to match screenshot */}
          <div className="flex items-center cursor-pointer" onClick={() => navigate('home')}>
            <span className="font-serif text-2xl md:text-3xl text-amber-500 tracking-wider">
              <span className="font-bold">Swarna</span> Virasat
            </span>
          </div>
          
          <div className="hidden md:flex items-center h-full">
            {/* Nav Links updated to match screenshot */}
            <div className="flex items-center space-x-8 mr-8">
              <button onClick={() => navigate('home')} className="text-stone-200 hover:text-amber-500 font-serif transition text-sm">Home</button>
              <button onClick={() => navigate('shop')} className="text-stone-200 hover:text-amber-500 font-serif transition text-sm">Artifacts</button>
              <button onClick={() => navigate('sell')} className="text-stone-200 hover:text-amber-500 font-serif transition flex items-center gap-1.5 text-sm">
                <Upload size={16} /> Sell Craft
              </button>
            </div>
            
            {/* Icons updated to match screenshot layout */}
            <div className="flex items-center space-x-5 border-l border-stone-700 pl-8 h-8 text-amber-500">
              <button onClick={() => navigate('cart')} className="hover:text-amber-400 relative transition">
                <ShoppingBag size={20} strokeWidth={1.5} />
                {cart.length > 0 && isLoggedIn && (
                  <span className="absolute -top-2 -right-2 bg-red-700 text-white text-[10px] font-bold rounded-full h-4 w-4 flex items-center justify-center">
                    {cart.length}
                  </span>
                )}
              </button>
              
              {isLoggedIn ? (
                <>
                  <button onClick={() => navigate('profile')} className="hover:text-amber-400 transition">
                    <User size={20} strokeWidth={1.5} />
                  </button>
                  <button onClick={handleLogout} className="text-stone-400 hover:text-amber-500 transition" title="Logout">
                    <LogOut size={20} strokeWidth={1.5} />
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => navigate('login')} className="hover:text-amber-400 transition" title="Login/Register">
                    <User size={20} strokeWidth={1.5} />
                  </button>
                  <button onClick={() => navigate('login')} className="text-stone-400 hover:text-amber-500 transition" title="Login">
                    <LogIn size={20} strokeWidth={1.5} />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="md:hidden flex items-center">
            <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="text-amber-500">
              {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
            </button>
          </div>
        </div>
      </div>

      {isMobileMenuOpen && (
        <div className="md:hidden bg-stone-900 border-b border-amber-600/30 absolute w-full">
          <div className="px-4 py-4 space-y-3">
            <button onClick={() => navigate('home')} className="block w-full text-left text-stone-200 font-serif">Home</button>
            <button onClick={() => navigate('shop')} className="block w-full text-left text-stone-200 font-serif">Artifacts</button>
            <button onClick={() => navigate('sell')} className="block w-full text-left text-stone-200 font-serif">Sell Craft</button>
            <button onClick={() => navigate('cart')} className="block w-full text-left text-amber-500 font-serif">Cart ({isLoggedIn ? cart.length : 0})</button>
            {isLoggedIn ? (
               <>
                 <button onClick={() => navigate('profile')} className="block w-full text-left text-amber-500 font-serif">My Profile</button>
                 <button onClick={handleLogout} className="block w-full text-left text-stone-400 font-serif">Logout</button>
               </>
            ) : (
              <button onClick={() => navigate('login')} className="block w-full text-left text-amber-500 font-serif">Login / Register</button>
            )}
          </div>
        </div>
      )}
    </nav>
  );

  const Home = () => (
    <div className="animate-fade-in">
      {/* Hero Section Updated to exactly match Screenshot */}
      <div className="relative bg-stone-950 min-h-[85vh] flex items-center justify-center overflow-hidden">
        
        {/* Background repeating pattern matching the screenshot opacity and scale */}
        <div className="absolute inset-0 opacity-15" style={{ backgroundImage: "url('2.jpg')", backgroundSize: '400px', backgroundPosition: 'center', backgroundRepeat: 'repeat' }}></div>
        <div className="absolute inset-0 bg-gradient-to-b from-stone-950/60 via-transparent to-stone-950"></div>
        
        <div className="relative z-10 text-center px-4 max-w-4xl mx-auto flex flex-col items-center justify-center -mt-10">
          <h1 className="font-serif text-5xl md:text-6xl lg:text-7xl text-amber-500 mb-6 drop-shadow-[0_4px_4px_rgba(0,0,0,0.8)] tracking-wide uppercase leading-tight">
            PRESERVE THE <br/> GOLDEN ERA
          </h1>
          <p className="text-stone-300 text-base md:text-lg mb-12 font-light tracking-wide max-w-3xl leading-relaxed">
            Discover authentic, hand-crafted artifacts, ancient sculptures, and classical paintings rooted in majestic Indian heritage. No digital copies, only physical masterpieces.
          </p>
          <button 
            onClick={() => navigate('shop')}
            className="bg-gradient-to-b from-amber-500 to-amber-700 text-stone-950 px-8 py-3.5 text-sm font-bold uppercase tracking-widest hover:scale-105 transition transform shadow-[0_0_40px_rgba(217,119,6,0.3)] rounded-sm"
          >
            EXPLORE ARTIFACTS
          </button>
        </div>
      </div>

      <div className="bg-stone-950 py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="font-serif text-3xl md:text-4xl text-amber-500 inline-block border-b border-amber-600/50 pb-4">Treasures of Antiquity</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {products.slice(0, 3).map(prod => (
              <div key={prod.id || prod._dbId} className="group relative cursor-pointer border border-amber-900/50 bg-stone-900 overflow-hidden" onClick={() => navigate('product', prod)}>
                <div className="h-80 overflow-hidden bg-stone-800">
                  <img src={prod.image} alt={prod.name} className="w-full h-full object-cover group-hover:scale-110 transition duration-700 opacity-80 group-hover:opacity-100" />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/40 to-transparent opacity-90"></div>
                <div className="absolute bottom-0 left-0 p-6 w-full text-center">
                  <h3 className="font-serif text-xl text-amber-400 mb-2">{prod.name}</h3>
                  <p className="text-amber-100/70 font-light">Discover</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const Shop = () => {
    const [activeCategory, setActiveCategory] = useState('All');
    const categories = ['All', 'Sculpture', 'Metalwork', 'Jewelry', 'Painting', 'Textile', 'Accessories'];

    const filteredProducts = activeCategory === 'All' 
      ? products 
      : products.filter(p => p.category === activeCategory);

    return (
      <div className="bg-stone-950 min-h-screen py-12 px-4 animate-fade-in">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-serif text-4xl text-amber-500 mb-2">The Grand Bazaar</h2>
          <p className="text-stone-400 mb-8 font-light border-b border-amber-900/50 pb-6">Authentic Indian craftsmanship, delivered to your palace.</p>
          
          <div className="flex flex-wrap gap-3 mb-10">
            {categories.map(cat => (
              <button 
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 border rounded-sm font-serif text-sm transition ${
                  activeCategory === cat 
                    ? 'bg-amber-600 text-stone-950 border-amber-600 font-bold' 
                    : 'bg-transparent text-amber-500 border-amber-600/50 hover:border-amber-500'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="text-center py-20 text-stone-500 font-serif text-xl">
              No artifacts found in this royal treasury category.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-8">
              {filteredProducts.map(prod => (
                <div key={prod.id || prod._dbId} className="bg-stone-900 border border-amber-900/50 group hover:border-amber-500/50 transition flex flex-col h-full">
                  <div className="h-64 overflow-hidden relative cursor-pointer" onClick={() => navigate('product', prod)}>
                    <img src={prod.image} alt={prod.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-500 opacity-90 group-hover:opacity-100 bg-stone-800" />
                    <div className="absolute top-2 right-2 bg-stone-950/80 px-3 py-1 text-xs uppercase tracking-widest text-amber-500 border border-amber-500/30 backdrop-blur-sm">
                      {prod.category}
                    </div>
                  </div>
                  <div className="p-5 flex flex-col flex-grow">
                    <h3 className="font-serif text-lg text-amber-100 mb-2 line-clamp-1 cursor-pointer hover:text-amber-400" onClick={() => navigate('product', prod)}>{prod.name}</h3>
                    <p className="text-amber-500 font-bold mb-4">{formatPrice(prod.price)}</p>
                    <div className="mt-auto flex gap-2">
                      <button onClick={() => navigate('product', prod)} className="flex-1 bg-transparent border border-amber-600/50 text-amber-500 py-2 hover:bg-amber-600/20 transition uppercase tracking-wider text-xs">
                        View Art
                      </button>
                      <button onClick={() => addToCart(prod)} className="flex-1 bg-transparent border border-amber-600 text-amber-500 py-2 hover:bg-amber-600 hover:text-stone-950 transition uppercase tracking-wider text-xs font-bold">
                        Add to Cart
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const ProductDetail = () => {
    if (!selectedProduct) return null;
    return (
      <div className="bg-stone-950 min-h-screen py-12 px-4 animate-fade-in">
        <div className="max-w-6xl mx-auto">
          <button onClick={() => navigate('shop')} className="flex items-center gap-2 text-amber-600 hover:text-amber-400 transition mb-8 uppercase tracking-widest text-sm font-bold">
            <ChevronLeft size={20} /> Return to Bazaar
          </button>
          <div className="flex flex-col md:flex-row gap-12">
            <div className="w-full md:w-1/2">
              <div className="border border-amber-900/50 p-2 bg-stone-900 relative">
                <img src={selectedProduct.image} alt={selectedProduct.name} className="w-full h-auto object-cover max-h-[600px] bg-stone-800" />
                <div className="absolute top-4 right-4 bg-stone-950/80 px-4 py-2 text-sm uppercase tracking-widest text-amber-500 border border-amber-500/30 backdrop-blur-sm">
                  {selectedProduct.category}
                </div>
              </div>
            </div>
            <div className="w-full md:w-1/2 flex flex-col justify-center">
              <p className="text-amber-600 tracking-widest uppercase text-sm mb-2 font-bold flex items-center gap-2">
                <ShieldCheck size={16} /> Verified Authentic
              </p>
              <h1 className="font-serif text-4xl md:text-5xl text-amber-400 mb-6">{selectedProduct.name}</h1>
              <p className="text-3xl text-amber-100 mb-8 font-light">{formatPrice(selectedProduct.price)}</p>
              <div className="prose prose-invert max-w-none mb-10">
                <p className="text-stone-300 leading-relaxed text-lg">{selectedProduct.description}</p>
              </div>
              <div className="flex gap-4 border-t border-amber-900/50 pt-8">
                <button onClick={() => addToCart(selectedProduct)} className="flex-1 bg-amber-600 text-stone-950 py-4 font-bold uppercase tracking-widest hover:bg-amber-500 transition flex justify-center items-center gap-2">
                  <ShoppingBag size={20} /> Add to Cart
                </button>
              </div>
              <div className="mt-8 flex items-center gap-2 text-stone-400 text-sm">
                <ShieldCheck size={18} className="text-amber-600" />
                <span>Authenticity Guaranteed • Secure Packaging • Insured Shipping</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const Cart = () => {
    if (!isLoggedIn) {
      return (
        <div className="bg-stone-950 min-h-screen py-20 px-4 text-center">
          <h2 className="font-serif text-3xl text-amber-500 mb-4">You must join the court to view your treasury.</h2>
          <button onClick={() => navigate('login')} className="bg-transparent border border-amber-600 text-amber-500 px-8 py-3 hover:bg-amber-600 hover:text-stone-950 transition uppercase tracking-wider">
            Login
          </button>
        </div>
      );
    }

    const total = cart.reduce((sum, item) => sum + item.price, 0);

    return (
      <div className="bg-stone-950 min-h-screen py-12 px-4 animate-fade-in">
        <div className="max-w-4xl mx-auto">
          <h2 className="font-serif text-3xl text-amber-500 mb-8 border-b border-amber-900/50 pb-4">Your Royal Treasury (Cart)</h2>
          
          {cart.length === 0 ? (
            <div className="text-center py-20 bg-stone-900 border border-amber-900/30">
              <p className="text-stone-400 text-lg mb-6">Your treasury is empty.</p>
              <button onClick={() => navigate('shop')} className="border border-amber-500 text-amber-500 px-6 py-3 hover:bg-amber-600 hover:text-stone-950 transition uppercase tracking-wider">
                Explore Artifacts
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {cart.map((item) => (
                <div key={item.cartDocId} className="flex items-center gap-6 bg-stone-900 border border-amber-900/50 p-4">
                  <img src={item.image} alt={item.name} className="w-24 h-24 object-cover border border-amber-900/50 bg-stone-800" />
                  <div className="flex-grow">
                    <h3 className="font-serif text-lg text-amber-100">{item.name}</h3>
                    <p className="text-amber-600 font-bold">{formatPrice(item.price)}</p>
                  </div>
                  <button onClick={() => removeFromCart(item.cartDocId)} className="text-stone-500 hover:text-red-500 p-2 transition">
                    <X size={24} />
                  </button>
                </div>
              ))}
              <div className="mt-8 border-t border-amber-900/50 pt-8 flex flex-col md:flex-row justify-between items-center gap-6">
                <div>
                  <p className="text-stone-400 text-sm uppercase tracking-widest">Total Offering</p>
                  <p className="font-serif text-4xl text-amber-400">{formatPrice(total)}</p>
                </div>
                <button onClick={() => navigate('checkout')} className="w-full md:w-auto bg-amber-600 text-stone-950 px-10 py-4 font-bold uppercase tracking-widest hover:bg-amber-500 transition">
                  Proceed to Checkout
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const Checkout = () => {
    const total = cart.reduce((sum, item) => sum + item.price, 0);
    const [status, setStatus] = useState('idle');

    const handlePayment = async (e) => {
      e.preventDefault();
      setStatus('processing');
      setTimeout(async () => {
        setStatus('success');
        await clearCart(); 
      }, 2000);
    };

    if (status === 'success') {
      return (
        <div className="bg-stone-950 min-h-screen py-20 px-4 flex items-center justify-center animate-fade-in">
          <div className="text-center bg-stone-900 p-12 border border-amber-500/50 max-w-lg shadow-[0_0_30px_rgba(217,119,6,0.2)]">
            <ShieldCheck size={64} className="text-amber-500 mx-auto mb-6" />
            <h2 className="font-serif text-3xl text-amber-400 mb-4">Transaction Successful</h2>
            <p className="text-stone-300 mb-8">Your royal artifacts will be dispatched to your palace securely.</p>
            <button onClick={() => navigate('shop')} className="bg-transparent border border-amber-600 text-amber-500 px-8 py-3 hover:bg-amber-600 hover:text-stone-950 transition uppercase tracking-wider">
              Return to Bazaar
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-stone-950 min-h-screen py-12 px-4 animate-fade-in">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row gap-12">
          <div className="w-full lg:w-2/3 bg-stone-900 p-8 border border-amber-900/50">
            <h2 className="font-serif text-2xl text-amber-500 mb-6 border-b border-amber-900/30 pb-4">Dispatch Details</h2>
            <form onSubmit={handlePayment}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div>
                  <label className="block text-amber-600 text-sm mb-2">Full Name</label>
                  <input required defaultValue={appUserProfile?.name || ''} type="text" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" placeholder="Maharaja / Maharani Name" />
                </div>
                <div>
                  <label className="block text-amber-600 text-sm mb-2">Email Address</label>
                  <input required defaultValue={appUserProfile?.email || ''} type="email" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-amber-600 text-sm mb-2">Palace Address (Shipping)</label>
                  <input required defaultValue={appUserProfile?.address || ''} type="text" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" placeholder="Full Street Address" />
                </div>
                <div>
                  <label className="block text-amber-600 text-sm mb-2">City / Kingdom</label>
                  <input required type="text" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" placeholder="City" />
                </div>
                <div>
                  <label className="block text-amber-600 text-sm mb-2">Postal Code</label>
                  <input required type="text" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" placeholder="PIN Code" />
                </div>
              </div>

              <h2 className="font-serif text-2xl text-amber-500 mb-6 border-b border-amber-900/30 pb-4 flex items-center gap-2">
                <CreditCard /> Payment Treasury
              </h2>
              <div className="space-y-6 mb-8">
                <div>
                  <label className="block text-amber-600 text-sm mb-2">Card Number</label>
                  <input required type="text" maxLength="16" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" placeholder="XXXX XXXX XXXX XXXX" />
                </div>
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <label className="block text-amber-600 text-sm mb-2">Expiry Date</label>
                    <input required type="text" placeholder="MM/YY" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" />
                  </div>
                  <div>
                    <label className="block text-amber-600 text-sm mb-2">CVV</label>
                    <input required type="password" maxLength="3" placeholder="***" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" />
                  </div>
                </div>
              </div>
              <button type="submit" disabled={status === 'processing'} className="w-full bg-amber-600 text-stone-950 py-4 font-bold uppercase tracking-widest hover:bg-amber-500 transition disabled:opacity-50">
                {status === 'processing' ? 'Processing Transaction...' : `Pay ${formatPrice(total)}`}
              </button>
            </form>
          </div>
          <div className="w-full lg:w-1/3">
            <div className="bg-stone-900 p-6 border border-amber-900/50 sticky top-24">
              <h3 className="font-serif text-xl text-amber-500 mb-4 border-b border-amber-900/30 pb-2">Order Summary</h3>
              <div className="space-y-4 mb-6 max-h-60 overflow-y-auto pr-2">
                {cart.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center text-sm">
                    <span className="text-amber-100 truncate pr-4">{item.name}</span>
                    <span className="text-amber-600 font-bold whitespace-nowrap">{formatPrice(item.price)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-amber-900/50 pt-4 flex justify-between items-center">
                <span className="text-stone-300">Subtotal</span>
                <span className="text-amber-100">{formatPrice(total)}</span>
              </div>
              <div className="flex justify-between items-center mt-2">
                <span className="text-stone-300">Royal Courier (Shipping)</span>
                <span className="text-amber-100">Complimentary</span>
              </div>
              <div className="border-t border-amber-500/50 pt-4 mt-4 flex justify-between items-center text-lg">
                <span className="text-amber-500 font-serif">Total</span>
                <span className="font-bold text-amber-400">{formatPrice(total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const Auth = ({ isLogin = true }) => {
    const [mode, setMode] = useState(isLogin ? 'login' : 'signup');
    const [loading, setLoading] = useState(false);
    
    const handleAuth = async (e) => {
      e.preventDefault();
      setLoading(true);
      
      const formData = new FormData(e.target);
      const email = formData.get('email');
      const password = formData.get('password');
      const name = formData.get('name') || 'Honored Guest';

      try {
        if (mode === 'signup') {
          // REAL Firebase User Creation
          const userCred = await createUserWithEmailAndPassword(auth, email, password);
          
          // Save their custom profile details to Firestore
          const profileRef = doc(db, 'artifacts', appId, 'users', userCred.user.uid, 'profile', 'data');
          await setDoc(profileRef, {
            name,
            email,
            phone: '',
            address: '',
            joinDate: new Date().toLocaleDateString()
          });

          showToast(`Welcome to the court, ${name}`);
        } else {
          // REAL Firebase Login
          await signInWithEmailAndPassword(auth, email, password);
          showToast("Welcome back to the court!");
        }
        navigate('home');
      } catch (error) {
        showToast(error.message.replace('Firebase: ', ''));
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="bg-stone-950 min-h-[80vh] flex items-center justify-center py-12 px-4 animate-fade-in relative">
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: "url('2.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}></div>
        <div className="bg-stone-900/90 p-8 md:p-12 border border-amber-600/40 max-w-md w-full relative z-10 backdrop-blur-sm shadow-[0_0_40px_rgba(217,119,6,0.1)]">
          <div className="text-center mb-8">
            <h2 className="font-serif text-3xl text-amber-500 mb-2">{mode === 'login' ? 'Enter the Vault' : 'Join the Court'}</h2>
            <p className="text-stone-400 text-sm">Authenticate your identity to acquire heritage pieces.</p>
          </div>
          <form onSubmit={handleAuth} className="space-y-5">
            {mode === 'signup' && (
              <div>
                <label className="block text-amber-600 text-xs uppercase tracking-wider mb-1">Full Name</label>
                <input required name="name" type="text" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" />
              </div>
            )}
            <div>
              <label className="block text-amber-600 text-xs uppercase tracking-wider mb-1">Email</label>
              <input required name="email" type="email" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" />
            </div>
            <div>
              <label className="block text-amber-600 text-xs uppercase tracking-wider mb-1">Passphrase</label>
              <input required name="password" type="password" minLength="6" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" />
            </div>
            <button disabled={loading} type="submit" className="w-full bg-amber-600 text-stone-950 py-3 mt-4 font-bold uppercase tracking-widest hover:bg-amber-500 transition disabled:opacity-50">
              {loading ? 'Consulting the Archives...' : (mode === 'login' ? 'Login' : 'Sign Up')}
            </button>
          </form>
          <div className="mt-6 text-center text-stone-400 text-sm">
            {mode === 'login' ? "Don't have an account? " : "Already part of the court? "}
            <button onClick={() => setMode(mode === 'login' ? 'signup' : 'login')} className="text-amber-500 hover:text-amber-400 border-b border-amber-500">
              {mode === 'login' ? 'Register Now' : 'Login Here'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const Profile = () => {
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState(appUserProfile || {});

    // Sync edit data when profile finally loads from DB
    useEffect(() => {
      if (appUserProfile) setEditData(appUserProfile);
    }, [appUserProfile]);

    const handleSave = async (e) => {
      e.preventDefault();
      if (!authUser) return;
      const profileRef = doc(db, 'artifacts', appId, 'users', authUser.uid, 'profile', 'data');
      await setDoc(profileRef, editData, { merge: true });
      setIsEditing(false);
      showToast("Profile updated in the royal registry.");
    };

    const handleDeleteArtifact = async (productId) => {
      try {
        const productRef = doc(db, 'artifacts', appId, 'public', 'data', 'products', productId);
        await deleteDoc(productRef);
        showToast("Artifact removed from the bazaar.");
      } catch (err) {
        console.error(err);
        showToast("Failed to remove artifact.");
      }
    };

    if (!isLoggedIn) return <Auth />;
    if (!appUserProfile) return <div className="bg-stone-950 min-h-screen flex items-center justify-center text-amber-500 font-serif text-2xl animate-pulse">Consulting the Archives...</div>;

    // Filter the global products to only show the ones uploaded by the current user
    const userArtifacts = products.filter(p => p.sellerId && p.sellerId === authUser.uid);

    return (
      <div className="bg-stone-950 min-h-screen py-12 px-4 animate-fade-in">
        <div className="max-w-4xl mx-auto bg-stone-900 border border-amber-900/50 p-6 md:p-10">
          <div className="flex items-center gap-4 mb-8 pb-6 border-b border-amber-900/30">
            <div className="h-20 w-20 bg-stone-950 border-2 border-amber-600 rounded-full flex items-center justify-center text-amber-500 text-3xl font-serif uppercase">
              {appUserProfile.name.charAt(0)}
            </div>
            <div>
              <h2 className="font-serif text-3xl text-amber-400">{appUserProfile.name}</h2>
              <p className="text-stone-400">Patron since {appUserProfile.joinDate || 'recently'}</p>
            </div>
          </div>
          <div className="mb-10">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-serif text-2xl text-amber-500">Personal Details</h3>
              {!isEditing && (
                <button onClick={() => { setEditData(appUserProfile); setIsEditing(true); }} className="text-sm text-amber-600 hover:text-amber-400 uppercase tracking-widest border border-amber-600/50 px-3 py-1">Edit</button>
              )}
            </div>
            {isEditing ? (
              <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-stone-950 p-6 border border-amber-900/30">
                <div>
                  <label className="block text-amber-600 text-xs uppercase mb-1">Full Name</label>
                  <input required value={editData.name} onChange={e => setEditData({...editData, name: e.target.value})} className="w-full bg-stone-900 border border-amber-900/50 text-amber-100 p-2 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-amber-600 text-xs uppercase mb-1">Email</label>
                  <input required disabled type="email" value={editData.email} className="w-full bg-stone-950 border border-amber-900/50 text-amber-100/50 p-2 focus:outline-none cursor-not-allowed" />
                </div>
                <div>
                  <label className="block text-amber-600 text-xs uppercase mb-1">Phone Number</label>
                  <input value={editData.phone || ''} onChange={e => setEditData({...editData, phone: e.target.value})} placeholder="+91 XXXXX XXXXX" className="w-full bg-stone-900 border border-amber-900/50 text-amber-100 p-2 focus:outline-none" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-amber-600 text-xs uppercase mb-1">Default Shipping Address</label>
                  <textarea value={editData.address || ''} onChange={e => setEditData({...editData, address: e.target.value})} rows="3" className="w-full bg-stone-900 border border-amber-900/50 text-amber-100 p-2 focus:outline-none"></textarea>
                </div>
                <div className="md:col-span-2 flex justify-end gap-4 mt-2">
                  <button type="button" onClick={() => setIsEditing(false)} className="px-6 py-2 text-stone-400 hover:text-stone-200 uppercase tracking-wider text-sm">Cancel</button>
                  <button type="submit" className="bg-amber-600 text-stone-950 px-8 py-2 font-bold uppercase tracking-widest hover:bg-amber-500">Save Changes</button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-y-6 gap-x-12">
                <div>
                  <p className="text-stone-500 text-sm uppercase tracking-wider mb-1">Email</p>
                  <p className="text-amber-100 text-lg">{appUserProfile.email}</p>
                </div>
                <div>
                  <p className="text-stone-500 text-sm uppercase tracking-wider mb-1">Phone</p>
                  <p className="text-amber-100 text-lg">{appUserProfile.phone || 'Not Provided'}</p>
                </div>
                <div className="md:col-span-2">
                  <p className="text-stone-500 text-sm uppercase tracking-wider mb-1">Address</p>
                  <p className="text-amber-100 text-lg">{appUserProfile.address || 'No palace address on record.'}</p>
                </div>
              </div>
            )}
          </div>

          {/* NEW SECTION: Seller Dashboard */}
          <div className="mt-12 pt-10 border-t border-amber-900/30">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-serif text-2xl text-amber-500">Your Artifacts in the Bazaar ({userArtifacts.length})</h3>
              <button onClick={() => navigate('sell')} className="text-sm bg-amber-900/30 text-amber-500 hover:text-amber-400 hover:bg-amber-900/50 uppercase tracking-widest border border-amber-600/50 px-4 py-2 transition">
                + Offer Art
              </button>
            </div>

            {userArtifacts.length === 0 ? (
              <div className="text-center py-12 bg-stone-950 border border-amber-900/30">
                <ImageIcon className="text-stone-700 mx-auto mb-3" size={32} />
                <p className="text-stone-400 text-sm">You have not listed any artifacts for sale yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {userArtifacts.map(art => (
                  <div key={art._dbId} className="flex items-center gap-4 bg-stone-950 border border-amber-900/50 p-4 relative group">
                    <img src={art.image} alt={art.name} className="w-20 h-20 object-cover border border-amber-900/50 bg-stone-800" />
                    <div className="flex-grow pr-8">
                      <h4 className="font-serif text-lg text-amber-100 line-clamp-1">{art.name}</h4>
                      <p className="text-amber-600 font-bold text-sm">{formatPrice(art.price)}</p>
                      <p className="text-stone-500 text-xs uppercase mt-1">{art.category}</p>
                    </div>
                    <button 
                      onClick={() => handleDeleteArtifact(art._dbId)} 
                      className="absolute right-4 text-stone-600 hover:text-red-500 transition p-2 bg-stone-900 rounded-full opacity-0 group-hover:opacity-100" 
                      title="Remove Artifact"
                    >
                      <X size={18} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    );
  };

  const SellArt = () => {
    if (!isLoggedIn) {
      return (
        <div className="bg-stone-950 min-h-screen py-20 px-4 text-center">
          <h2 className="text-amber-500 text-2xl font-serif mb-4">You must join the court to consign artifacts.</h2>
          <button onClick={() => navigate('login')} className="border border-amber-500 text-amber-500 px-6 py-2">Login Here</button>
        </div>
      );
    }

    const [isDragging, setIsDragging] = useState(false);
    const [imagePreview, setImagePreview] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const processFile = (file) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showToast("Please upload a valid visual depiction (Image).");
        return;
      }
      // Keep under 800KB to stay well within Firestore's 1MB document limit
      if (file.size > 800 * 1024) {
        showToast("The image is too large for the royal archives (Max 800KB).");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result);
      reader.readAsDataURL(file);
    };

    const handleSell = async (e) => {
      e.preventDefault();
      setIsSubmitting(true);
      
      try {
        const formData = new FormData(e.target);
        const newProduct = {
          id: Date.now(),
          name: formData.get('title'),
          price: Number(formData.get('price')),
          category: formData.get('category'),
          description: formData.get('description'),
          image: imagePreview || '2.jpg', // fallback image
          sellerId: authUser.uid
        };

        const productsRef = collection(db, 'artifacts', appId, 'public', 'data', 'products');
        await addDoc(productsRef, newProduct);
        
        showToast("Artifact successfully added to the bazaar!");
        navigate('shop');
      } catch (error) {
        console.error("Error adding artifact:", error);
        showToast("Failed to list artifact: " + error.message);
      } finally {
        setIsSubmitting(false);
      }
    };

    return (
      <div className="bg-stone-950 min-h-screen py-12 px-4 animate-fade-in">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="font-serif text-3xl md:text-4xl text-amber-500 mb-2">Offer Your Artifacts</h2>
            <p className="text-stone-400 font-light">Present physical, handcrafted treasures to the global court.</p>
          </div>

          <form onSubmit={handleSell} className="bg-stone-900 border border-amber-900/50 p-6 md:p-10 flex flex-col md:flex-row gap-10">
            <div className="w-full md:w-1/3 flex flex-col gap-4">
              <p className="text-amber-600 text-sm uppercase tracking-wider">Visual Depiction</p>
              
              <label 
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
                onDrop={(e) => { e.preventDefault(); setIsDragging(false); processFile(e.dataTransfer.files[0]); }}
                className={`border-2 border-dashed h-64 bg-stone-950 flex flex-col items-center justify-center p-4 text-center cursor-pointer transition relative overflow-hidden ${isDragging ? 'border-amber-500 bg-amber-900/20' : 'border-amber-900/50 hover:border-amber-700'}`}
              >
                 {imagePreview ? (
                   <img src={imagePreview} alt="Preview" className="absolute inset-0 w-full h-full object-cover" />
                 ) : (
                   <>
                     <ImageIcon className={`${isDragging ? 'text-amber-500' : 'text-stone-600'} mb-2 transition`} size={40} />
                     <p className="text-stone-400 text-sm mb-2 font-serif">Drag & Drop image here</p>
                     <p className="text-stone-600 text-xs uppercase tracking-widest">or click to browse</p>
                     <p className="text-stone-600 text-[10px] mt-4">Max 800KB</p>
                   </>
                 )}
                 <input 
                    type="file" 
                    accept="image/*"
                    onChange={(e) => processFile(e.target.files[0])}
                    className="hidden"
                  />
              </label>
              {imagePreview && (
                <button type="button" onClick={() => setImagePreview(null)} className="text-xs text-red-500 hover:text-red-400 uppercase tracking-widest text-center mt-2">
                  Remove Image
                </button>
              )}
            </div>

            <div className="w-full md:w-2/3 space-y-6">
              <div>
                <label className="block text-amber-600 text-xs uppercase tracking-wider mb-1">Artifact Title</label>
                <input required name="title" type="text" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" placeholder="e.g. Royal Jaipur Sword" />
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-amber-600 text-xs uppercase tracking-wider mb-1">Value (INR)</label>
                  <input required name="price" type="number" min="1" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" placeholder="0" />
                </div>
                <div>
                  <label className="block text-amber-600 text-xs uppercase tracking-wider mb-1">Category</label>
                  <select required name="category" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500 appearance-none">
                    <option value="Sculpture">Sculpture</option>
                    <option value="Metalwork">Metalwork</option>
                    <option value="Jewelry">Jewelry</option>
                    <option value="Painting">Painting (Canvas/Oil)</option>
                    <option value="Textile">Textile & Tapestry</option>
                    <option value="Accessories">Ancient Accessories</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-amber-600 text-xs uppercase tracking-wider mb-1">Detailed Description</label>
                <textarea required name="description" rows="5" className="w-full bg-stone-950 border border-amber-900/50 text-amber-100 p-3 focus:outline-none focus:border-amber-500" placeholder="Detail the history, materials, and craftsmanship..."></textarea>
              </div>
              <div className="pt-4 border-t border-amber-900/30">
                 <button type="submit" disabled={isSubmitting} className="w-full bg-amber-600 text-stone-950 py-4 font-bold uppercase tracking-widest hover:bg-amber-500 transition disabled:opacity-50">
                  {isSubmitting ? 'Securing in Vault...' : 'List Artifact in Bazaar'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-stone-950 text-amber-50 font-sans selection:bg-amber-900 selection:text-amber-100 relative">
      <Toast />
      <Navbar />
      <main>
        {currentView === 'home' && <Home />}
        {currentView === 'shop' && <Shop />}
        {currentView === 'product' && <ProductDetail />}
        {currentView === 'cart' && <Cart />}
        {currentView === 'checkout' && <Checkout />}
        {currentView === 'login' && <Auth isLogin={true} />}
        {currentView === 'signup' && <Auth isLogin={false} />}
        {currentView === 'profile' && <Profile />}
        {currentView === 'sell' && <SellArt />}
      </main>
      <footer className="bg-stone-950 border-t border-amber-900/50 py-12 text-center text-stone-500 text-sm mt-auto">
        <div className="max-w-7xl mx-auto px-4">
          <p className="font-serif text-xl text-amber-600 mb-4 opacity-50">Swarna Virasat</p>
          <p>&copy; 2026 Swarna Virasat. Preserving the physical heritage of ancient India.</p>
          <p className="mt-2 text-xs">No digital arts accepted. Strict authenticity policies apply.</p>
        </div>
      </footer>
      <style>{`
        .animate-fade-in { animation: fadeIn 0.3s ease-out; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  );
}