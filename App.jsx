import React, { useState, useEffect, useRef } from 'react';
import { 
  Camera, Plus, Search, Trash2, Edit, Save, X, Barcode, 
  MapPin, Box, Loader2, AlertTriangle, FileSpreadsheet 
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { 
  getFirestore, collection, addDoc, deleteDoc, doc, updateDoc, 
  onSnapshot, serverTimestamp, query, orderBy 
} from 'firebase/firestore';

// --- CONFIGURAÇÃO DO FIREBASE (Lógica Híbrida) ---
let firebaseConfig;
let appId = 'default-app-id';

// Sanitiza o App ID para uso em caminhos do Firestore (remove caracteres inválidos)
if (typeof __app_id !== 'undefined') {
  appId = __app_id.replace(/[\/.]/g, '_');
}

try {
  // 1. Tenta usar a configuração automática do ambiente (Preview)
  if (typeof __firebase_config !== 'undefined') {
    firebaseConfig = JSON.parse(__firebase_config);
  } else {
    // 2. Fallback para suas chaves de Produção (Seu Projeto)
    firebaseConfig = {
      apiKey: "AIzaSyA6xdRBIrpG2Ps23mKGMNZ1t5PQv0_86HQ",
      authDomain: "patrimonio-1e9b4.firebaseapp.com",
      projectId: "patrimonio-1e9b4",
      storageBucket: "patrimonio-1e9b4.firebasestorage.app",
      messagingSenderId: "434783748098",
      appId: "1:434783748098:web:c5e9d6c73be3f08565271b",
      measurementId: "G-X7RFEGL054"
    };
  }
} catch (e) {
  console.error("Erro na configuração:", e);
}

// Inicialização segura
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- Componentes ---

const BarcodeScanner = ({ onScanSuccess, onCancel }) => {
  const [error, setError] = useState(null);
  const readerId = "reader-custom-element";

  useEffect(() => {
    // Carrega script da câmera dinamicamente
    if (document.getElementById('html5-qrcode-script')) {
      startScanner();
      return;
    }
    const script = document.createElement('script');
    script.id = 'html5-qrcode-script';
    script.src = "https://unpkg.com/html5-qrcode";
    script.async = true;
    script.onload = () => startScanner();
    document.body.appendChild(script);
  }, []);

  const startScanner = async () => {
    if (!window.Html5Qrcode) return;
    try {
      const html5QrCode = new window.Html5Qrcode(readerId);
      const config = { fps: 10, qrbox: { width: 250, height: 150 }, aspectRatio: 1.0 };
      await html5QrCode.start({ facingMode: "environment" }, config, 
        (text) => { onScanSuccess(text); html5QrCode.stop().then(() => html5QrCode.clear()); },
        () => {}
      );
    } catch (err) { setError("Erro na câmera. Verifique permissões (HTTPS necessário)."); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black bg-opacity-95 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl overflow-hidden w-full max-w-sm">
        <div className="p-4 flex justify-between items-center bg-gray-100">
          <span className="font-bold text-black">Escanear</span>
          <button onClick={onCancel} className="text-black"><X /></button>
        </div>
        <div id={readerId} className="bg-black min-h-[250px] text-white flex items-center justify-center">
          {error || "Carregando câmera..."}
        </div>
      </div>
    </div>
  );
};

const ConfirmModal = ({ isOpen, onClose, onConfirm }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="bg-white p-6 rounded-xl max-w-sm w-full text-center shadow-2xl">
        <div className="flex justify-center mb-4"><AlertTriangle className="w-12 h-12 text-red-500" /></div>
        <h3 className="text-lg font-bold mb-2 text-gray-900">Excluir Item?</h3>
        <p className="text-gray-500 mb-6">Essa ação não pode ser desfeita.</p>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 py-2 bg-gray-100 text-gray-700 rounded-lg">Cancelar</button>
          <button onClick={onConfirm} className="flex-1 py-2 bg-red-600 text-white rounded-lg">Excluir</button>
        </div>
      </div>
    </div>
  );
};

// --- App Principal ---

export default function App() {
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [view, setView] = useState('list');
  const [isScanning, setIsScanning] = useState(false);
  const [formData, setFormData] = useState({ id: null, code: '', name: '', location: '', description: '', image: null });
  const [itemToDelete, setItemToDelete] = useState(null);

  // Auth Híbrida (Suporta tanto o ambiente de teste quanto produção)
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Erro Auth:", error);
      }
    };
    initAuth();
    return onAuthStateChanged(auth, setUser);
  }, []);

  // Busca de Dados
  useEffect(() => {
    if (!user) return;
    
    // Define a coleção correta dependendo do ambiente
    let colRef;
    if (typeof __firebase_config !== 'undefined') {
      // Ambiente de Teste (Caminho Privado do Usuário)
      colRef = collection(db, 'artifacts', appId, 'users', user.uid, 'assets');
    } else {
      // Ambiente de Produção (Sua coleção personalizada)
      colRef = collection(db, 'patrimonio');
    }

    const q = query(colRef, orderBy('timestamp', 'desc'));
    
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          name: data.name || '',
          code: data.code || '',
          location: data.location || '',
          description: data.description || '',
          image: data.image || null,
          date: data.timestamp ? new Date(data.timestamp.seconds * 1000).toLocaleDateString('pt-BR') : ''
        };
      });
      setItems(list);
    }, (err) => console.error("Erro Busca:", err));
    return unsub;
  }, [user]);

  // Exportar Excel
  const handleExport = () => {
    if (!items.length) return alert("Nada para exportar");
    const csvContent = [
      "Nome,Código,Local,Descrição,Data",
      ...items.map(i => `"${i.name}","${i.code}","${i.location}","${i.description}","${i.date}"`)
    ].join("\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `patrimonio_${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
  };

  // Salvar
  const handleSave = async () => {
    if (!formData.name) return alert("Nome obrigatório");
    
    // Determina a coleção correta novamente para salvar
    let colRef;
    if (typeof __firebase_config !== 'undefined') {
      colRef = collection(db, 'artifacts', appId, 'users', user.uid, 'assets');
    } else {
      colRef = collection(db, 'patrimonio');
    }

    const data = { ...formData, timestamp: serverTimestamp() };
    delete data.id;

    try {
      if (formData.id) {
        // Atualização precisa do caminho correto do documento
        let docRef;
        if (typeof __firebase_config !== 'undefined') {
          docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'assets', formData.id);
        } else {
          docRef = doc(db, 'patrimonio', formData.id);
        }
        await updateDoc(docRef, data);
      } else {
        await addDoc(colRef, data);
      }
      setView('list'); setFormData({ id: null, code: '', name: '', location: '', description: '', image: null });
    } catch (e) { console.error(e); alert("Erro ao salvar: " + e.message); }
  };

  // Deletar
  const handleDelete = async () => {
    if (itemToDelete) {
      try {
        let docRef;
        if (typeof __firebase_config !== 'undefined') {
          docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'assets', itemToDelete);
        } else {
          docRef = doc(db, 'patrimonio', itemToDelete);
        }
        await deleteDoc(docRef);
      } catch (e) { console.error(e); }
      setItemToDelete(null);
    }
  };

  const handleImage = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (r) => setFormData(p => ({...p, image: r.target.result}));
      reader.readAsDataURL(file);
    }
  };

  if (!user) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-blue-600"/></div>;

  return (
    <div className="min-h-screen pb-20 max-w-md mx-auto bg-gray-50 shadow-xl overflow-hidden font-sans text-gray-900">
      
      <header className="bg-blue-600 p-4 text-white flex justify-between items-center shadow-md sticky top-0 z-10">
        <div className="flex items-center gap-2">
            <Box className="w-6 h-6" />
            <h1 className="font-bold text-lg">Patrimônio</h1>
        </div>
        <div className="flex gap-2">
          {view === 'list' && (
            <button onClick={handleExport} className="p-2 bg-blue-700 hover:bg-blue-800 rounded-full">
              <FileSpreadsheet className="w-5 h-5" />
            </button>
          )}
          {view === 'form' && <button onClick={() => setView('list')} className="text-sm bg-blue-800 px-3 py-1 rounded-full">Voltar</button>}
        </div>
      </header>

      <main className="p-4">
        {view === 'list' ? (
          <div className="space-y-4">
             {items.map(item => (
               <div key={item.id} className="bg-white p-3 rounded-xl shadow-sm border border-gray-100 flex gap-3 items-center">
                 <div className="w-16 h-16 bg-gray-100 rounded-lg flex-shrink-0 overflow-hidden flex items-center justify-center">
                   {item.image ? <img src={item.image} className="w-full h-full object-cover"/> : <Box className="text-gray-300 w-6 h-6"/>}
                 </div>
                 <div className="flex-1 min-w-0">
                   <h3 className="font-bold text-gray-800 truncate">{item.name}</h3>
                   <div className="flex items-center gap-2 mt-1">
                     <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">{item.code || "S/ Cód"}</span>
                     <span className="text-xs text-gray-500 truncate">{item.location}</span>
                   </div>
                 </div>
                 <div className="flex flex-col gap-2">
                   <button onClick={() => { setFormData(item); setView('form'); }} className="text-blue-500"><Edit size={18}/></button>
                   <button onClick={() => setItemToDelete(item.id)} className="text-red-400"><Trash2 size={18}/></button>
                 </div>
               </div>
             ))}
             {!items.length && <div className="text-center text-gray-400 mt-10">Lista vazia.</div>}
          </div>
        ) : (
          <div className="bg-white p-4 rounded-xl shadow-sm space-y-4">
            <h2 className="font-bold text-lg text-gray-800">{formData.id ? 'Editar' : 'Novo'} Item</h2>
            
            <div>
              <label className="text-xs text-gray-500 font-bold uppercase mb-1 block">Código</label>
              <div className="flex gap-2">
                <input value={formData.code} onChange={e => setFormData({...formData, code: e.target.value})} className="flex-1 border p-3 rounded-lg bg-gray-50 outline-none focus:ring-2 focus:ring-blue-500" placeholder="000000" />
                <button onClick={() => setIsScanning(true)} className="bg-gray-800 text-white p-3 rounded-lg"><Camera/></button>
              </div>
            </div>

            {['Nome', 'Local', 'Descrição'].map((label) => (
              <div key={label}>
                <label className="text-xs text-gray-500 font-bold uppercase mb-1 block">{label}</label>
                {label === 'Descrição' ? (
                  <textarea value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full border p-3 rounded-lg bg-gray-50 outline-none focus:ring-2 focus:ring-blue-500 h-24"/>
                ) : (
                  <input 
                    value={label === 'Nome' ? formData.name : formData.location} 
                    onChange={e => setFormData({...formData, [label === 'Nome' ? 'name' : 'location']: e.target.value})} 
                    className="w-full border p-3 rounded-lg bg-gray-50 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                )}
              </div>
            ))}

            <div>
              <label className="text-xs text-gray-500 font-bold uppercase mb-1 block">Foto</label>
              <input type="file" onChange={handleImage} className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"/>
            </div>

            <button onClick={handleSave} className="w-full bg-blue-600 text-white p-4 rounded-xl font-bold shadow-lg shadow-blue-200 mt-2">Salvar</button>
          </div>
        )}
      </main>

      {view === 'list' && (
        <button onClick={() => { setFormData({id:null, code:'', name:'', location:'', description:'', image:null}); setView('form'); }} 
          className="fixed bottom-6 right-6 bg-blue-600 text-white w-14 h-14 rounded-full shadow-xl flex items-center justify-center z-20 hover:scale-105 transition-transform">
          <Plus size={32}/>
        </button>
      )}

      {isScanning && <BarcodeScanner onScanSuccess={(c) => { setFormData(prev => ({...prev, code: c})); setIsScanning(false); }} onCancel={() => setIsScanning(false)} />}
      <ConfirmModal isOpen={!!itemToDelete} onClose={() => setItemToDelete(null)} onConfirm={handleDelete} />
    </div>
  );
}