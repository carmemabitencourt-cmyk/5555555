import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getFirestore, collection, addDoc, onSnapshot,
  query, orderBy, doc, updateDoc, serverTimestamp
} from 'firebase/firestore';
import {
  getAuth, signInAnonymously, onAuthStateChanged,
  signInWithCustomToken
} from 'firebase/auth';
import {
  MapPin, ShoppingBag, User, Phone, Award,
  MessageCircle, Search, X, AlertCircle, Home,
  Navigation, Plus, Stethoscope, GraduationCap,
  Bus, ShieldAlert, Info, ChevronRight, Settings,
  Zap, Briefcase, Heart, Send, Clock
} from 'lucide-react';

// --- CONFIGURAÇÃO FIREBASE (Injetada pelo ambiente) ---
const firebaseConfig = typeof __firebase_config !== 'undefined'
  ? JSON.parse(__firebase_config)
  : {
      apiKey: "placeholder",
      authDomain: "placeholder",
      projectId: "placeholder",
      storageBucket: "placeholder",
      messagingSenderId: "placeholder",
      appId: "placeholder"
    };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'hub-taubate-mvp';

// --- CATEGORIAS DO PROJETO ---
const CATEGORIES = [
  { id: 'SAÚDE', label: 'Saúde', icon: Stethoscope, color: 'bg-rose-500', light: 'bg-rose-50', text: 'text-rose-600' },
  { id: 'EDUCAÇÃO', label: 'Educação', icon: GraduationCap, color: 'bg-blue-500', light: 'bg-blue-50', text: 'text-blue-600' },
  { id: 'COMÉRCIO', label: 'Comércio', icon: ShoppingBag, color: 'bg-emerald-500', light: 'bg-emerald-50', text: 'text-emerald-600' },
  { id: 'TRANSPORTE', label: 'Transporte', icon: Bus, color: 'bg-slate-700', light: 'bg-slate-100', text: 'text-slate-700' },
  { id: 'EMERGÊNCIA', label: 'Emergência', icon: ShieldAlert, color: 'bg-orange-500', light: 'bg-orange-50', text: 'text-orange-600' },
  { id: 'SERVIÇOS', label: 'Serviços', icon: Briefcase, color: 'bg-amber-500', light: 'bg-amber-50', text: 'text-amber-600' }
];

export default function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('home');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCat, setSelectedCat] = useState(null);
  const [locals, setLocals] = useState([]);
  const [helpRequests, setHelpRequests] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [loading, setLoading] = useState(true);

  // 1. Ciclo de Autenticação (Regra 3)
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Erro na autenticação:", err);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      if (u) {
        const saved = localStorage.getItem('hub-user-profile');
        const profile = saved ? JSON.parse(saved) : { name: 'Vizinho de Taubaté', bairro: 'Vila Olímpia' };
        setUser({ ...u, ...profile });
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 2. Sincronização em Tempo Real (Regras 1 e 2)
  useEffect(() => {
    if (!user) return;

    // Escuta Locais Públicos
    const localsRef = collection(db, 'artifacts', appId, 'public', 'data', 'locals');
    const unsubLocals = onSnapshot(localsRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setLocals(data);
    }, (err) => console.error("Erro ao carregar locais:", err));

    // Escuta Mural de Ajuda
    const helpRef = collection(db, 'artifacts', appId, 'public', 'data', 'help');
    const unsubHelp = onSnapshot(helpRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Ordenação manual em memória para evitar necessidade de índices compostos (Regra 2)
      setHelpRequests(data.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    }, (err) => console.error("Erro ao carregar ajuda:", err));

    return () => { unsubLocals(); unsubHelp(); };
  }, [user]);

  // Lógica de Filtro
  const filteredLocals = useMemo(() => {
    return locals.filter(item => {
      const matchesSearch = item.nome?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCat = !selectedCat || item.cat === selectedCat;
      return matchesSearch && matchesCat;
    });
  }, [locals, searchTerm, selectedCat]);

  // Ações de Escrita
  const handleAddLocal = async (e) => {
    e.preventDefault();
    if (!user) return;
    const formData = new FormData(e.target);
    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'locals'), {
        nome: formData.get('nome'),
        cat: formData.get('cat'),
        tipo: formData.get('tipo'),
        tel: formData.get('tel'),
        gestao: formData.get('gestao'),
        createdBy: user.uid,
        createdAt: serverTimestamp()
      });
      setShowAddModal(false);
    } catch (err) {
      console.error("Erro ao salvar local:", err);
    }
  };

  const handlePostHelp = async (e) => {
    e.preventDefault();
    if (!user) return;
    const text = e.target.helpText.value;
    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'help'), {
        text,
        userName: user.name,
        userId: user.uid,
        createdAt: serverTimestamp()
      });
      e.target.reset();
    } catch (err) {
      console.error("Erro ao publicar ajuda:", err);
    }
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4">
      <Zap size={48} className="text-blue-600 animate-pulse" />
      <p className="text-slate-400 font-bold text-xs uppercase tracking-widest">A carregar o bairro...</p>
    </div>
  );

  return (
    <div className="max-w-md mx-auto min-h-screen bg-slate-50 flex flex-col relative shadow-2xl font-sans overflow-hidden">

      {/* Header Fixo */}
      <header className="bg-white/90 backdrop-blur-xl px-6 pt-12 pb-6 sticky top-0 z-40 border-b border-slate-100">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg">
              <Zap size={20} fill="currentColor" />
            </div>
            <div>
              <span className="font-black text-slate-900 text-base block leading-none">Hub Taubaté</span>
              <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest mt-1 inline-block">{user?.bairro}</span>
            </div>
          </div>
          <button onClick={() => setActiveTab('profile')} className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center overflow-hidden border border-slate-200">
            <User size={18} className="text-slate-500" />
          </button>
        </div>

        <div className="relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-blue-500 transition-colors" size={18} />
          <input
            type="text"
            placeholder="O que procura no bairro?"
            className="w-full pl-12 pr-4 py-4 bg-slate-100/50 border-2 border-transparent focus:border-blue-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto pb-32 p-6 scroll-smooth">

        {/* ABA: INÍCIO (EXPLORAR) */}
        {activeTab === 'home' && (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div>
              <h2 className="text-2xl font-black text-slate-900 leading-none">Categorias</h2>
              <p className="text-slate-400 font-bold text-xs mt-2 uppercase tracking-tighter">Navegação rápida Roberto</p>
            </div>

            {/* Flashcards Animados */}
            <div className="grid grid-cols-2 gap-4">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCat(cat.id)}
                  className={`${cat.light} p-5 rounded-[2.5rem] flex flex-col items-start text-left border-2 ${selectedCat === cat.id ? 'border-blue-500' : 'border-transparent'} active:scale-95 transition-all group relative overflow-hidden h-36 shadow-sm`}
                >
                  <div className={`w-10 h-10 ${cat.color} rounded-xl flex items-center justify-center text-white mb-3 shadow-md group-hover:rotate-12 transition-transform`}>
                    <cat.icon size={20} />
                  </div>
                  <span className={`font-black text-base leading-tight ${cat.text}`}>{cat.label}</span>
                  <div className="absolute -bottom-2 -right-2 opacity-10">
                    <cat.icon size={60} />
                  </div>
                </button>
              ))}
            </div>

            {/* Resultados Dinâmicos */}
            <div className="space-y-4">
              <div className="flex justify-between items-center px-2">
                <h3 className="font-black text-slate-900 text-xs uppercase tracking-widest">
                  {selectedCat ? `Filtro: ${selectedCat}` : 'Destaques Recentes'}
                </h3>
                {selectedCat && <button onClick={() => setSelectedCat(null)} className="text-blue-600 font-black text-[10px] uppercase">Ver Todos</button>}
              </div>

              {filteredLocals.length > 0 ? filteredLocals.map(item => (
                <div key={item.id} className="bg-white rounded-[2rem] p-5 border border-slate-100 shadow-sm hover:border-blue-100 transition-all">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex gap-4 items-center">
                      <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400">
                        <Navigation size={20} />
                      </div>
                      <div className="flex-1">
                        <h4 className="font-black text-slate-900 leading-tight">{item.nome}</h4>
                        <div className="flex flex-wrap gap-2 mt-1">
                          <span className="bg-blue-50 text-blue-600 text-[8px] font-black px-2 py-0.5 rounded-full uppercase">Gestão: {item.gestao || 'Privada'}</span>
                          <span className="text-[10px] text-slate-400 font-bold">{item.tipo}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => item.tel && window.open(`tel:${item.tel}`)}
                      className="flex-1 py-3 bg-slate-900 text-white rounded-xl font-black text-[10px] uppercase flex items-center justify-center gap-2 active:scale-95 transition-all shadow-lg shadow-slate-200"
                    >
                      <Phone size={14} /> Contacto
                    </button>
                    <button className="p-3 bg-slate-100 text-slate-600 rounded-xl active:scale-95 transition-all">
                      <MapPin size={18} />
                    </button>
                  </div>
                </div>
              )) : (
                <div className="text-center py-12 bg-white rounded-[2rem] border-2 border-dashed border-slate-200">
                  <Info className="mx-auto text-slate-300 mb-2" size={32} />
                  <p className="text-slate-400 font-bold text-xs uppercase italic">Sem registos nesta área.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ABA: MURAL DE AJUDA */}
        {activeTab === 'help' && (
          <div className="space-y-6 animate-in slide-in-from-right duration-500">
            <div className="bg-gradient-to-br from-indigo-600 to-blue-700 rounded-[2.5rem] p-8 text-white shadow-2xl relative overflow-hidden">
              <h2 className="text-3xl font-black tracking-tight mb-2">Mural Solidário</h2>
              <p className="text-blue-100 text-sm font-medium">Ligue-se aos vizinhos. Ajude ou peça ajuda em tempo real.</p>
              <div className="absolute -bottom-6 -right-6 opacity-20 rotate-12">
                <Heart size={120} fill="white" />
              </div>
            </div>

            <form onSubmit={handlePostHelp} className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm space-y-3">
              <textarea
                name="helpText"
                placeholder="Ex: Alguém conhece um explicador de matemática no Ana Rosa?"
                className="w-full p-4 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-blue-500 outline-none font-medium text-sm min-h-[100px] resize-none"
                required
              />
              <button className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-2 shadow-lg shadow-blue-100 active:scale-95 transition-transform">
                <Send size={16} /> Publicar no Mural
              </button>
            </form>

            <div className="space-y-4">
              <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2">Pedidos de Ajuda</h3>
              {helpRequests.map(req => (
                <div key={req.id} className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm group">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center font-black">
                      {req.userName?.charAt(0)}
                    </div>
                    <div>
                      <p className="font-black text-slate-900 text-sm">{req.userName}</p>
                      <p className="text-slate-400 text-[9px] font-bold uppercase tracking-wider">Vizinho Colaborador</p>
                    </div>
                  </div>
                  <p className="text-slate-600 font-medium text-sm leading-relaxed mb-4 italic">"{req.text}"</p>
                  <button className="flex items-center gap-2 text-blue-600 font-black text-[10px] uppercase group-hover:gap-3 transition-all">
                    Oferecer ajuda agora <ChevronRight size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ABA: PERFIL */}
        {activeTab === 'profile' && (
          <div className="space-y-8 animate-in slide-in-from-bottom duration-500 text-center pt-10">
            <div className="relative inline-block">
              <div className="w-32 h-32 bg-blue-600 rounded-[3rem] flex items-center justify-center text-white text-5xl font-black shadow-2xl rotate-3">
                {user?.name?.charAt(0)}
              </div>
              <div className="absolute -bottom-2 -right-2 bg-yellow-400 p-3 rounded-2xl border-4 border-white shadow-lg">
                <Award size={24} className="text-slate-900" />
              </div>
            </div>
            <div>
              <h3 className="text-3xl font-black text-slate-900">{user?.name}</h3>
              <p className="text-slate-400 font-black text-xs uppercase tracking-widest mt-1">Nível 2 • Morador de {user?.bairro}</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                <p className="text-2xl font-black text-slate-900">{locals.filter(l => l.createdBy === user.uid).length}</p>
                <p className="text-[10px] font-black text-slate-400 uppercase">Contribuições</p>
              </div>
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                <p className="text-2xl font-black text-slate-900">150</p>
                <p className="text-[10px] font-black text-slate-400 uppercase">Pontos Hub</p>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-6 border border-slate-100 text-left space-y-4 shadow-sm">
              <h4 className="font-black text-xs uppercase text-slate-400 tracking-widest px-2">Gestão de Conta</h4>
              <button onClick={() => { localStorage.clear(); window.location.reload(); }} className="w-full p-4 bg-rose-50 text-rose-600 rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-2">
                Eliminar Dados Locais
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Navegação Inferior Customizada */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white/95 backdrop-blur-xl border-t border-slate-100 px-10 py-5 flex justify-between items-center z-50 rounded-t-[2.5rem] shadow-[0_-10px_40px_rgba(0,0,0,0.08)]">
        <button onClick={() => setActiveTab('home')} className={`transition-all ${activeTab === 'home' ? 'text-blue-600 scale-110' : 'text-slate-300'}`}>
          <Home size={26} strokeWidth={activeTab === 'home' ? 3 : 2} />
        </button>
        <button
          onClick={() => setShowAddModal(true)}
          className="w-14 h-14 bg-blue-600 text-white rounded-2xl shadow-xl shadow-blue-200 -mt-10 flex items-center justify-center active:scale-90 transition-all border-4 border-white"
        >
          <Plus size={30} strokeWidth={3} />
        </button>
        <button onClick={() => setActiveTab('help')} className={`transition-all ${activeTab === 'help' ? 'text-blue-600 scale-110' : 'text-slate-300'}`}>
          <Heart size={26} strokeWidth={activeTab === 'help' ? 3 : 2} />
        </button>
      </nav>

      {/* Modal de Contribuição */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-6 animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-[3rem] p-8 shadow-2xl relative animate-in zoom-in-95">
            <button onClick={() => setShowAddModal(false)} className="absolute top-6 right-6 text-slate-300 hover:text-slate-900 transition-colors">
              <X size={24} />
            </button>
            <h3 className="text-2xl font-black text-slate-900 mb-6 tracking-tight">Registar Local</h3>
            <form onSubmit={handleAddLocal} className="space-y-4">
              <input name="nome" placeholder="Nome do Estabelecimento" required className="w-full p-4 bg-slate-50 rounded-2xl outline-none font-bold text-sm border-2 border-transparent focus:border-blue-600 transition-all" />
              <select name="cat" className="w-full p-4 bg-slate-50 rounded-2xl outline-none font-bold text-sm border-2 border-transparent focus:border-blue-600 transition-all">
                {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <input name="tipo" placeholder="Tipo (ex: Clínica, Mercearia)" className="w-full p-4 bg-slate-50 rounded-2xl outline-none font-bold text-sm border-2 border-transparent focus:border-blue-600 transition-all" />
              <input name="tel" placeholder="Telefone de Contacto" className="w-full p-4 bg-slate-50 rounded-2xl outline-none font-bold text-sm border-2 border-transparent focus:border-blue-600 transition-all" />
              <input name="gestao" placeholder="Gestão (ex: Pública, João Silva)" className="w-full p-4 bg-slate-50 rounded-2xl outline-none font-bold text-sm border-2 border-transparent focus:border-blue-600 transition-all" />
              <button className="w-full py-5 bg-blue-600 text-white rounded-[1.5rem] font-black shadow-xl shadow-blue-100 transition-all active:scale-95 mt-4">Submeter para Validação</button>
            </form>
          </div>
        </div>
      )}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
        body { font-family: 'Plus Jakarta Sans', sans-serif; -webkit-tap-highlight-color: transparent; }
        ::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  );
}
