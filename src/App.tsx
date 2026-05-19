/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  setDoc, 
  doc, 
  getDoc,
  writeBatch,
  increment,
  deleteDoc,
  getDocs
} from 'firebase/firestore';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { 
  BookOpen, 
  AlertTriangle, 
  User as UserIcon,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Upload,
  Settings,
  Calculator,
  Check,
  ChevronDown,
  FileText,
  Printer,
  X,
  Edit2,
  Trash2,
  Plus,
  Eye,
  EyeOff,
  Copy,
  Download,
  Search,
  Bell,
  CheckSquare,
  Edit3,
  BarChart2
} from 'lucide-react';
import { Toaster, toast } from 'react-hot-toast';
import { db, auth } from './lib/firebase';
import { CLASSES_DATA } from './lib/students';
import { getClassesDatesForStage, isHoliday, getHolidayReason, STAGES } from './lib/dateUtils';
import { cn } from './lib/utils';

// --- Types ---
type HomeworkStatus = 'feito' | 'nao_feito' | 'feriado';
type BookStatus = 'trouxe' | 'nao_trouxe';

interface Student {
  id: string;
  name: string;
  className: string;
  bookStrikes: number; // Dynamically computed now
  unacknowledgedStrikes?: number; // Dynamically computed now
  acknowledgedStrikes?: Record<string, number>;
}

interface RecordData {
  id: string;
  studentId: string;
  date: string;
  className: string;
  homework?: HomeworkStatus;
  book?: BookStatus;
  infractions?: string[];
}

export const INFRACTIONS_LIST = [
  { id: 'atraso', label: 'Chegar atrasado' },
  { id: 'para_casa', label: 'Sem "para casa"' },
  { id: 'uniforme', label: 'Sem uniforme' },
  { id: 'desrespeito', label: 'Desrespeitar colega/prof.' },
  { id: 'conversa', label: 'Conversar em excesso' },
  { id: 'material', label: 'Sem material escolar' },
  { id: 'outras_ativ', label: 'Outras matérias em sala' },
  { id: 'patrimonio', label: 'Danificar patrimônio' },
  { id: 'celular', label: 'Uso de celular' },
  { id: 'ativ_sala', label: 'Sem ativ. em sala' },
];

import { createPortal } from 'react-dom';

function RecordCell({ 
  studentId, 
  date, 
  record, 
  onUpdate, 
  readOnly,
  isCritical,
}: { 
  studentId: string, 
  date: string, 
  record?: RecordData, 
  onUpdate: (sId: string, d: string, inf: string[]) => void, 
  readOnly?: boolean,
  isCritical?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node) &&
          buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    
    const handleScroll = () => setIsOpen(false);

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('scroll', handleScroll, true);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  let currentInfractions = record?.infractions || [];
  
  if (!record?.infractions) {
    const mapped: string[] = [];
    if (record?.homework === 'nao_feito') mapped.push('para_casa');
    if (record?.book === 'nao_trouxe') mapped.push('material');
    currentInfractions = mapped;
  }

  const toggleInfraction = (infId: string) => {
    const newInfractions = currentInfractions.includes(infId)
      ? currentInfractions.filter(id => id !== infId)
      : [...currentInfractions, infId];
    onUpdate(studentId, date, newInfractions);
  };

  const hasInfractions = currentInfractions.length > 0;
  const missingMaterial = currentInfractions.includes('material');
  const showAlert = isCritical && missingMaterial;

  const toggleOpen = () => {
    if (readOnly) return;
    if (!isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + 4,
        left: rect.left + (rect.width / 2)
      });
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <button 
        ref={buttonRef}
        onClick={toggleOpen}
        className={cn(
          "w-full px-1.5 py-1.5 min-w-[70px] rounded text-[9px] font-bold uppercase transition-colors flex items-center justify-between gap-1 border",
          showAlert
            ? "bg-red-600 text-white border-red-700 shadow-sm"
            : hasInfractions 
              ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100" 
              : "bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100"
        )}
      >
        <div className="flex flex-row items-center justify-center flex-1 gap-1">
          {showAlert && <AlertTriangle size={10} />}
          <span>{hasInfractions ? `${currentInfractions.length} Registro${currentInfractions.length > 1 ? 's' : ''}` : 'Regular'}</span>
        </div>
        {!showAlert && <ChevronDown size={10} />}
      </button>

      {isOpen && createPortal(
        <div 
          ref={popoverRef}
          className="fixed w-[210px] bg-white border border-slate-200 shadow-[0_10px_40px_-5px_rgba(0,0,0,0.3)] rounded-lg z-[9999] p-1.5 flex flex-col gap-0.5"
          style={{ top: coords.top, left: coords.left, transform: 'translateX(-50%)' }}
        >
          {INFRACTIONS_LIST.map(inf => {
            const isActive = currentInfractions.includes(inf.id);
            return (
              <button
                key={inf.id}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleInfraction(inf.id);
                }}
                className={cn(
                  "text-[10px] flex items-center gap-2 p-1.5 rounded hover:bg-slate-100 transition-colors text-left",
                  isActive ? "bg-red-50 text-red-700 font-medium hover:bg-red-100" : "text-slate-700 font-medium"
                )}
              >
                <div className={cn(
                  "w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 transition-colors",
                  isActive ? "bg-red-500 border-red-500 text-white" : "border-slate-300 bg-white"
                )}>
                  {isActive && <Check size={10} strokeWidth={3} />}
                </div>
                <span className="leading-tight">{inf.label}</span>
              </button>
            )
          })}
        </div>,
        document.body
      )}
    </div>
  );
}

const provider = new GoogleAuthProvider();

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Admin Mode
  const [adminMode, setAdminMode] = useState(false);
  const [adminUsernameInput, setAdminUsernameInput] = useState("");
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [showAdminError, setShowAdminError] = useState(false);
  const [loginForm, setLoginForm] = useState<'options'|'guest'|'admin'>('options');
  const [viewMode, setViewMode] = useState<string>('consolidado');
  const [teachers, setTeachers] = useState<{uid: string, name: string}[]>([]);

  // Guest Mode
  const [guestMode, setGuestMode] = useState(false);
  const [guestPasswordInput, setGuestPasswordInput] = useState("");
  const [globalGuestPassword, setGlobalGuestPassword] = useState("201282");
  const [showGuestError, setShowGuestError] = useState(false);
  const [showGuestPassword, setShowGuestPassword] = useState(false);

  const [activeClass, setActiveClass] = useState<string>("9° ANO A");
  const [activeStage, setActiveStage] = useState<string>(STAGES[1].id); // Default to 2nd Stage
  const [maxPoints, setMaxPoints] = useState<number>(3);
  
  // All data
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [allRecords, setAllRecords] = useState<RecordData[]>([]);
  
  const [initializing, setInitializing] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [coordinationLimit, setCoordinationLimit] = useState(3);
  const [searchQuery, setSearchQuery] = useState("");
  const [importText, setImportText] = useState("");
  const [reportStudent, setReportStudent] = useState<Student | null>(null);
  const [reportPeriod, setReportPeriod] = useState<'stage' | 'all'>('stage');
  
  const [classesList, setClassesList] = useState<string[]>(Object.keys(CLASSES_DATA));
  const [showManageClasses, setShowManageClasses] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const [editingClass, setEditingClass] = useState<{oldName: string, newName: string} | null>(null);
  
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editingStudentName, setEditingStudentName] = useState("");
  
  const [customHolidays, setCustomHolidays] = useState<string[]>([]);
  const [newHolidayDate, setNewHolidayDate] = useState("");
  const [mainView, setMainView] = useState<'table' | 'summary'>('table');
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set());
  const [showBulkEditModal, setShowBulkEditModal] = useState(false);

  const generatePassword = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
  };

  const generateAndSaveGuestPassword = async () => {
    if (!adminMode) return;
    const newPwd = generatePassword();
    await setDoc(doc(db, 'settings', 'general'), { guestPassword: newPwd }, { merge: true });
  };

  const dates = useMemo(() => getClassesDatesForStage(activeStage), [activeStage]);

  const totalPossibleDays = useMemo(() => {
    return dates.filter(d => !isHoliday(d, customHolidays)).length;
  }, [dates, customHolidays]);

  const filteredRecords = useMemo(() => {
    if (viewMode === 'consolidado') {
      return allRecords;
    }
    return allRecords.filter(r => r.teacherId === viewMode || !r.teacherId);
  }, [allRecords, viewMode]);

  // Migration for old records
  useEffect(() => {
    if (user && !adminMode && !guestMode) {
      allRecords.forEach(async (r) => {
        if (!r.teacherId) {
          try {
            await setDoc(doc(db, 'records', r.id), {
              teacherId: user.uid,
              teacherName: user.displayName || 'Professor(a)'
            }, { merge: true });
          } catch (e) {
            console.error("Migration error:", e);
          }
        }
      });
    }
  }, [allRecords, user, adminMode, guestMode]);

  // Derived state for instant class switching
  const students = useMemo(() => {
    const stageDates = new Set(dates.map(d => format(d, 'yyyy-MM-dd')));

    return allStudents.filter(s => s.className === activeClass).sort((a, b) => a.name.localeCompare(b.name)).map(s => {
      let bookStrikes = 0;
      allRecords.filter(r => r.studentId === s.id).forEach(r => {
        if (stageDates.has(r.date)) {
          let dayStrikes = 0;
          if (r.infractions) {
            if (r.infractions.length > 0) dayStrikes++;
          } else {
            if (r.homework === 'nao_feito') dayStrikes++;
            if (r.book === 'nao_trouxe') dayStrikes++;
          }
          if (dayStrikes > 0) bookStrikes++;
        }
      });
      
      const ackStrikes = s.acknowledgedStrikes?.[activeStage] || 0;
      const unacknowledgedStrikes = Math.max(0, bookStrikes - ackStrikes);

      return { ...s, bookStrikes, unacknowledgedStrikes };
    });
  }, [allStudents, allRecords, activeClass, dates, activeStage]);

  const displayStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const lowerQ = searchQuery.toLowerCase();
    return students.filter(s => s.name.toLowerCase().includes(lowerQ));
  }, [students, searchQuery]);

  const prevHolidaysRef = React.useRef<string[] | null>(null);
  const notifiedStudentsRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    if (prevHolidaysRef.current !== null) {
      if (customHolidays.length > prevHolidaysRef.current.length) {
        toast('Um novo feriado personalizado foi adicionado!', { icon: '🔔' });
      }
    }
    prevHolidaysRef.current = customHolidays;
  }, [customHolidays]);

  useEffect(() => {
    if (students.length > 0) {
      const coordinationStudents = students.filter(s => s.unacknowledgedStrikes! >= coordinationLimit);
      
      coordinationStudents.forEach(s => {
        if (!notifiedStudentsRef.current.has(s.id)) {
          toast.error(`Alerta: O aluno ${s.name} atingiu ${s.unacknowledgedStrikes} registros.`, {
            duration: 5000,
            icon: '⚠️'
          });
          notifiedStudentsRef.current.add(s.id);
        }
      });
    }
  }, [students, coordinationLimit]);

  const toggleCellSelection = (studentId: string, dateStr: string) => {
    const id = `${studentId}_${dateStr}`;
    const newSet = new Set(selectedCells);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedCells(newSet);
  };

  const applyBulkInfractions = async (infractions: string[]) => {
    if (selectedCells.size === 0) return;
    
    // Build an array of update tasks
    // For simplicity, we can just call updateInfractions for each cell?
    // Wait, updateInfractions uses batched calls internally if we optimize, but updateInfractions is per-cell right now.
    // Let's iterate and call updateInfractions(studentId, date, infractions)
    // Actually updateInfractions is async or state modifying?
    
    // Wait, updateInfractions handles one record. Calling it N times could make 20 network requests.
    // Better to do a writeBatch.
    
    try {
      const batch = writeBatch(db);
      
      const teacherName = adminMode ? 'Administração' : (teachers.find(t => t.uid === viewMode)?.name || 'Professor(a)');
      const teacherId = viewMode === 'consolidado' ? 'admin' : viewMode;

      selectedCells.forEach(cell => {
        const [studentId, dateStr] = cell.split('_');
        
        let recordIdStr = '';
        if (viewMode === 'consolidado') {
           // Delete all existing teacher records for this student and date
           allRecords.filter(r => r.studentId === studentId && r.date === dateStr).forEach(r => {
             batch.delete(doc(db, 'records', r.id));
           });
           recordIdStr = `${studentId}_${dateStr}_admin`;
        } else {
           recordIdStr = `${studentId}_${dateStr}_${teacherId}`;
        }
        
        batch.set(doc(db, 'records', recordIdStr), {
          studentId,
          date: dateStr,
          className: activeClass,
          infractions,
          teacherId,
          teacherName
        });
      });
      
      await batch.commit();
      toast.success('Alterações aplicadas a todas as células selecionadas!');
      setBulkMode(false);
      setSelectedCells(new Set());
      setShowBulkEditModal(false);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao aplicar infrações em lote.');
    }
  };

  const records = useMemo(() => {
    return filteredRecords.filter(r => r.className === activeClass);
  }, [filteredRecords, activeClass]);

  // Auth Listener
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        setGuestMode(false);
        setViewMode(u.uid); // Ensure teacher's viewMode defaults to their own UID
      }
      setLoading(false);
    });
  }, []);

  // Settings Listener
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'general'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.guestPassword) setGlobalGuestPassword(String(data.guestPassword).trim());
        else setGlobalGuestPassword("201282");
        
        if (data.coordinationLimit !== undefined) setCoordinationLimit(data.coordinationLimit);
        else setCoordinationLimit(3);
        
        if (data.classes && Array.isArray(data.classes)) {
          setClassesList(data.classes);
        } else {
          setClassesList(Object.keys(CLASSES_DATA));
        }

        if (data.customHolidays && Array.isArray(data.customHolidays)) {
          setCustomHolidays(data.customHolidays);
        } else {
          setCustomHolidays([]);
        }
      } else {
        setGlobalGuestPassword("");
        setCoordinationLimit(3);
        setClassesList(Object.keys(CLASSES_DATA));
        setCustomHolidays([]);
      }
    }, (error) => {
      console.error("Error fetching general settings:", error);
    });
    return () => unsub();
  }, []);

  // Fetch All Students
  useEffect(() => {
    if (!user && !guestMode && !adminMode) return;
    const unsubscribe = onSnapshot(collection(db, 'students'), (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student));
      setAllStudents(data);
    });
    return () => unsubscribe();
  }, [user, guestMode, adminMode]);

  // Fetch All Records
  useEffect(() => {
    if (!user && !guestMode && !adminMode) return;
    const unsubscribe = onSnapshot(collection(db, 'records'), (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as RecordData));
      console.log("All records:", data);
      setAllRecords(data);
    });
    return () => unsubscribe();
  }, [user, guestMode, adminMode]);

  useEffect(() => {
    console.log("activeClass:", activeClass);
    console.log("classesList:", classesList);
  }, [activeClass, classesList]);

  // Fetch Teachers
  useEffect(() => {
    if (!user && !guestMode && !adminMode) return;
    const unsubscribe = onSnapshot(collection(db, 'teachers'), (snapshot) => {
      const data = snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as {uid: string, name: string}));
      setTeachers(data);
    });
    return () => unsubscribe();
  }, [user, guestMode, adminMode]);

  // Sync current teacher to DB
  useEffect(() => {
    if (user && !adminMode && !guestMode) {
      setDoc(doc(db, 'teachers', user.uid), {
        uid: user.uid,
        name: user.displayName || 'Professor(a)',
        email: user.email,
        photoURL: user.photoURL
      }, { merge: true }).catch(console.error);
    }
  }, [user, adminMode, guestMode]);

  const exportToCSV = () => {
    if (!displayStudents || displayStudents.length === 0) {
      toast.error('Não há alunos nesta turma para exportar.');
      return;
    }

    // Cabecalho
    let csvStr = 'Estudante,Turma,Nota Total,Ocorrencias Livro,Situacao';
    dates.forEach(date => {
      csvStr += `,${format(date, 'dd/MM')}`;
    });
    csvStr += '\n';

    // Linhas
    displayStudents.forEach(student => {
      const studentRecords = records.filter(r => r.studentId === student.id);
      const points = calculatePoints(student.id);
      const isCoordination = student.unacknowledgedStrikes! >= coordinationLimit;
      const sit = isCoordination ? 'COORDENACAO' : (student.unacknowledgedStrikes! > 0 ? `${student.unacknowledgedStrikes} Registro(s)` : 'Regular');
      
      let row = `"${student.name}","${student.className}",${points},${student.bookStrikes},"${sit}"`;
      
      dates.forEach(date => {
        const dateStr = format(date, 'yyyy-MM-dd');
        let rep = 'Regular';
        if (isHoliday(date, customHolidays)) {
          rep = 'Feriado';
        } else {
          const rec = studentRecords.filter(r => r.date === dateStr);
          if (rec.length > 0) {
            let infCount = 0;
            rec.forEach(r => {
              if (r.infractions && r.infractions.length > 0) infCount += 1;
              else if (r.homework === 'nao_feito' || r.book === 'nao_trouxe') infCount += 1;
            });
             rep = infCount > 0 ? `Infra(s)` : 'Ok';
          }
        }
        row += `,"${rep}"`;
      });
      csvStr += row + '\n';
    });

    const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `relatorio_${activeClass.replace(/\s+/g, '_')}_${format(new Date(), 'yyyyMMdd')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Download do CSV concluído!');
  };

  const handleLogin = async () => {
    try {
      const res = await signInWithPopup(auth, provider);
      if (res.user) {
        await setDoc(doc(db, 'teachers', res.user.uid), {
          uid: res.user.uid,
          name: res.user.displayName || 'Professor(a)',
          email: res.user.email,
          photoURL: res.user.photoURL
        }, { merge: true });
        setViewMode(res.user.uid);
      }
    } catch (error: any) {
      console.error("Login failed", error);
      alert("Erro ao fazer login. Se estiver no preview, tente abrir em uma nova guia. Detalhes: " + error.message);
    }
  };

  const handleLogout = () => {
    auth.signOut();
    setGuestMode(false);
    setAdminMode(false);
    setLoginForm('options');
  };

  const handleAdminLogin = () => {
    if (adminUsernameInput === 'admin' && adminPasswordInput === '201282') {
      setAdminMode(true);
      setShowAdminError(false);
      setViewMode('consolidado');
    } else {
      setShowAdminError(true);
    }
  };

  const handleGuestLogin = async () => {
    let currentPwd = globalGuestPassword;
    
    // Fallback: se a senha global ainda estiver vazia, tenta buscar diretamente do banco
    if (!currentPwd) {
      try {
        const docRef = doc(db, 'settings', 'general');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists() && docSnap.data().guestPassword) {
          currentPwd = String(docSnap.data().guestPassword).trim();
          setGlobalGuestPassword(currentPwd);
        } else {
          currentPwd = "201282";
          setGlobalGuestPassword(currentPwd);
        }
      } catch (err) {
        console.error("Erro ao buscar senha:", err);
      }
    }

    if (!currentPwd) {
      alert("Erro: A senha de visitante ainda não foi criada pelo professor. Peça ao professor para entrar e gerar uma senha nas Configurações.");
      return;
    }

    const cleanInput = guestPasswordInput.replace(/\s+/g, '');
    const cleanReal = currentPwd.replace(/\s+/g, '');

    if (cleanInput.toLowerCase() === cleanReal.toLowerCase()) {
      setGuestMode(true);
      setShowGuestError(false);
      setViewMode('consolidado');
    } else {
      setShowGuestError(true);
    }
  };

  const handleImport = async () => {
    if ((!adminMode && !user) || !importText.trim()) return;
    
    const studentNames = importText.split('\n')
      .map(n => n.trim())
      .filter(n => n.length > 0);
      
    const uniqueNewNames = Array.from(new Set(studentNames));
    const existingStudents = allStudents.filter(s => s.className === activeClass);
    const existingNames = new Set(existingStudents.map(s => s.name));
    
    const namesToAdd = uniqueNewNames.filter(n => !existingNames.has(n));

    if (namesToAdd.length === 0) {
      setImportText("");
      setShowImport(false);
      return;
    }

    setInitializing(true);
    
    try {
      const chores = [...namesToAdd];
      while (chores.length > 0) {
        const batch = writeBatch(db);
        const chunk = chores.splice(0, 400);

        chunk.forEach(name => {
          const docRef = doc(collection(db, 'students'));
          batch.set(docRef, {
              name,
              className: activeClass,
              bookStrikes: 0,
              createdAt: new Date().toISOString()
          });
        });

        // Add timeout to prevent hanging forever
        await Promise.race([
          batch.commit(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 10000))
        ]);
      }
      
      setImportText("");
      setShowImport(false);
      alert("Alunos importados com sucesso!");
    } catch (error) {
      console.error("Import failed:", error);
      alert("Aviso: Falha ao importar alunos. Os dados foram salvos localmente, mas não conseguimos alcançar o servidor no momento. Recarregue a página se isso persistir.");
      setImportText("");
      setShowImport(false); // Force close modal so user is not stuck!
    } finally {
      setInitializing(false);
    }
  };

  const initializeClass = async () => {
    if ((!adminMode && !user) || students.length > 0) return;
    
    const studentNames = CLASSES_DATA[activeClass] || [];
    if (studentNames.length === 0) return;
    
    setInitializing(true);
    
    try {
      const chores = [...studentNames];
      while (chores.length > 0) {
        const batch = writeBatch(db);
        const chunk = chores.splice(0, 400);
        
        chunk.forEach(name => {
          const studentRef = doc(collection(db, 'students'));
          batch.set(studentRef, {
            name,
            className: activeClass,
            bookStrikes: 0,
            createdAt: new Date().toISOString()
          });
        });
        
        // Execute batch in background
        batch.commit().catch(e => console.error("Init batch write error:", e));
      }
    } catch (error) {
      console.error("Initialization failed", error);
      alert("Erro ao carregar lista padrão. Verifique sua conexão e tente novamente.");
    } finally {
      setInitializing(false);
    }
  };

  const acknowledgeWarning = async (studentId: string) => {
    if (!user && !adminMode) return;
    const student = allStudents.find(s => s.id === studentId);
    if (!student) return;
    
    const currentStrikes = students.find(s => s.id === studentId)?.bookStrikes || 0;
    
    const studentRef = doc(db, 'students', studentId);
    await setDoc(studentRef, {
      acknowledgedStrikes: {
        ...(student.acknowledgedStrikes || {}),
        [activeStage]: currentStrikes
      }
    }, { merge: true });
  };

  const updateInfractions = async (studentId: string, date: string, infractions: string[]) => {
    let tId = user?.uid;
    let tName = user?.displayName;
    
    if (adminMode) {
      if (viewMode === 'consolidado') {
        try {
          // If admin edits in 'consolidado' view, we overwrite the whole day for this student
          // by deleting all teacher records and saving a single definitive 'admin' record.
          const batch = writeBatch(db);
          allRecords.filter(r => r.studentId === studentId && r.date === date).forEach(r => {
             batch.delete(doc(db, 'records', r.id));
          });
          
          const recordId = `${studentId}_${date}_admin`;
          batch.set(doc(db, 'records', recordId), {
            studentId,
            date,
            className: activeClass,
            infractions,
            teacherId: 'admin',
            teacherName: 'Administração'
          });
          await batch.commit();
        } catch (err) {
          console.error(err);
          alert("Falha de permissão ao salvar! O banco está negando as edições. Verifique sua conexão e regras do Firestore.");
        }
        return;
      } else {
        tId = viewMode; // teacher ID
        tName = teachers.find(t => t.uid === viewMode)?.name || 'Professor(a)';
      }
    }
    
    if (!tId) return;

    const recordId = `${studentId}_${date}_${tId}`;
    const recordRef = doc(db, 'records', recordId);
    
    try {
      await setDoc(recordRef, {
        studentId,
        date,
        className: activeClass,
        infractions,
        teacherId: tId,
        teacherName: tName || 'Desconhecido'
      }, { merge: true });
    } catch (err) {
      console.error(err);
      alert("Falha de permissão ao salvar! O banco está negando as edições. Verifique sua conexão e regras do Firestore.");
    }
  };

  const updateStudentName = async () => {
    if ((!adminMode && !user) || !editingStudent || !editingStudentName.trim()) return;
    try {
        await setDoc(doc(db, 'students', editingStudent.id), { name: editingStudentName.trim() }, { merge: true });
        setEditingStudent(null);
        setEditingStudentName("");
    } catch (e) {
        console.error(e);
        alert("Erro ao atualizar nome do aluno.");
    }
  };

  const deleteStudent = async (studentId: string) => {
    if (!adminMode) return;
    if (!window.confirm("Certeza que deseja deletar este aluno? Esta ação não pode ser desfeita.")) return;
    try {
        await deleteDoc(doc(db, 'students', studentId));
    } catch (e) {
         console.error(e);
    }
  };

  const [showConfirmDeleteAll, setShowConfirmDeleteAll] = useState(false);

  const deleteAllStudentsInDatabase = async () => {
    if (!adminMode && !user) return;
    
    setInitializing(true);
    try {
      const operations: any[] = [];
      const collectionsToDelete = ['students', 'records', 'teachers'];
      
      for (const coll of collectionsToDelete) {
        const snap = await getDocs(collection(db, coll));
        snap.forEach(docSnap => {
          operations.push(docSnap.ref);
        });
      }

      // Execute in chunks with batch
      while (operations.length > 0) {
        const chunk = operations.splice(0, 400);
        const batch = writeBatch(db);
        chunk.forEach(ref => batch.delete(ref));
        await Promise.race([
          batch.commit(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout na exclusão')), 10000))
        ]);
      }
      
      // Reset general settings
      await setDoc(doc(db, 'settings', 'general'), { classes: [] });

      alert("Banco de dados completamente zerado com sucesso!");
      setShowSettings(false);
      setShowConfirmDeleteAll(false);
    } catch (error) {
      console.error(error);
      alert("Erro ao excluir ou a conexão falhou. Se não apagou, recarregue e tente novamente.");
    } finally {
      setInitializing(false);
    }
  };

  const addClass = async () => {
    if ((!adminMode && !user) || !newClassName.trim() || classesList.includes(newClassName.trim())) return;
    const newList = [...classesList, newClassName.trim()];
    await setDoc(doc(db, 'settings', 'general'), { classes: newList }, { merge: true });
    setNewClassName("");
  };

  const deleteClass = async (className: string) => {
    if (!adminMode && !user) return;
    if (!window.confirm(`Tem certeza que deseja deletar a turma "${className}"? Isso NÃO deletará os alunos. `)) return;
    const newList = classesList.filter(c => c !== className);
    await setDoc(doc(db, 'settings', 'general'), { classes: newList }, { merge: true });
    if (activeClass === className && newList.length > 0) setActiveClass(newList[0]);
  };

  const renameClass = async () => {
    if ((!adminMode && !user) || !editingClass || !editingClass.newName.trim()) return;
    const oldName = editingClass.oldName;
    const newName = editingClass.newName.trim();
    if (oldName === newName) {
        setEditingClass(null);
        return;
    }
    const newList = classesList.map(c => c === oldName ? newName : c);
    
    const batch = writeBatch(db);
    allStudents.filter(s => s.className === oldName).forEach(s => {
        batch.update(doc(db, 'students', s.id), { className: newName });
    });
    allRecords.filter(r => r.className === oldName).forEach(r => {
        batch.update(doc(db, 'records', r.id), { className: newName });
    });
    
    try {
      await batch.commit();
      await setDoc(doc(db, 'settings', 'general'), { classes: newList }, { merge: true });
      if (activeClass === oldName) setActiveClass(newName);
      setEditingClass(null);
    } catch (e) {
        console.error(e);
        alert("Erro ao renomear turma.");
    }
  };

  // Performance optimized lookup map
  const recordsMap = useMemo(() => {
    const map = new Map<string, RecordData>();
    records.forEach(r => {
      const key = `${r.studentId}_${r.date}`;
      const existing = map.get(key);
      if (existing) {
        let existingInfs = existing.infractions || [];
        if (!existing.infractions) {
           if (existing.homework === 'nao_feito') existingInfs = [...existingInfs, 'para_casa'];
           if (existing.book === 'nao_trouxe') existingInfs = [...existingInfs, 'material'];
        }
        let rInfs = r.infractions || [];
        if (!r.infractions) {
           if (r.homework === 'nao_feito') rInfs = [...rInfs, 'para_casa'];
           if (r.book === 'nao_trouxe') rInfs = [...rInfs, 'material'];
        }
        const mergedInfractions = Array.from(new Set([...existingInfs, ...rInfs]));
        map.set(key, { ...existing, infractions: mergedInfractions });
      } else {
        map.set(key, { ...r });
      }
    });
    return map;
  }, [records]);

  const calculatePoints = (studentId: string) => {
    if (totalPossibleDays === 0) return 0;
    
    if (viewMode === 'consolidado') {
      const activeTeachersForStudent = new Set<string>();
      allRecords.forEach(r => {
        if (r.studentId === studentId && r.teacherId) {
          activeTeachersForStudent.add(r.teacherId);
        }
      });
      
      if (activeTeachersForStudent.size === 0) return maxPoints;
      
      let totalTeachersPoints = 0;
      activeTeachersForStudent.forEach(tId => {
        let daysWithInfractions = 0;
        dates.forEach(date => {
          if (isHoliday(date, customHolidays)) return;
          const dStr = format(date, 'yyyy-MM-dd');
          const r = allRecords.find(x => x.studentId === studentId && x.teacherId === tId && x.date === dStr);
          let hasInfraction = false;
          if (r) {
            if (r.infractions) {
              if (r.infractions.length > 0) hasInfraction = true;
            } else {
              if (r.homework === 'nao_feito' || r.book === 'nao_trouxe') hasInfraction = true;
            }
          }
          if (hasInfraction) daysWithInfractions++;
        });
        const validDays = totalPossibleDays - daysWithInfractions;
        const proportion = validDays / totalPossibleDays;
        totalTeachersPoints += Math.max(0, proportion * maxPoints);
      });
      return Number((totalTeachersPoints / activeTeachersForStudent.size).toFixed(2));
    }
    
    let daysWithInfractions = 0;
    
    dates.forEach(date => {
      if (isHoliday(date, customHolidays)) return;

      const dStr = format(date, 'yyyy-MM-dd');
      const rId = `${studentId}_${dStr}`;
      const record = recordsMap.get(rId);
      
      let hasInfraction = false;
      if (record) {
        if (record.infractions) {
          if (record.infractions.length > 0) hasInfraction = true;
        } else {
          if (record.homework === 'nao_feito') hasInfraction = true;
          if (record.book === 'nao_trouxe') hasInfraction = true;
        }
      }

      if (hasInfraction) {
        daysWithInfractions++;
      }
    });

    const validDays = totalPossibleDays - daysWithInfractions;
    const proportion = validDays / totalPossibleDays;
    const netPoints = Math.max(0, proportion * maxPoints);
    return Number(netPoints.toFixed(2));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-slate-700"></div>
      </div>
    );
  }

  if (!user && !guestMode && !adminMode) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 p-8 text-center shadow-xl">
          <div className="bg-slate-800 w-16 h-16 rounded-xl flex items-center justify-center mx-auto mb-6">
            <BookOpen className="w-8 h-8 text-white" />
          </div>
          <div className="space-y-2 mb-8">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">CGE INTERATIVO</h1>
          </div>
          
          {loginForm === 'options' && (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={handleLogin}
                className="w-full py-3 px-6 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-bold transition-all shadow-md active:scale-[0.98]"
              >
                Entrar com Google (Professor)
              </button>
              <button
                type="button"
                onClick={() => setLoginForm('admin')}
                className="w-full py-3 px-6 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold transition-all shadow-md active:scale-[0.98]"
              >
                Entrar como Administrador
              </button>
              <button
                type="button"
                onClick={() => setLoginForm('guest')}
                className="w-full py-3 px-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold transition-all shadow-md active:scale-[0.98]"
              >
                Entrar como Visitante
              </button>
            </div>
          )}

          {loginForm === 'admin' && (
             <div className="flex flex-col gap-3">
               <div className="text-left flex flex-col gap-3">
                 <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Usuário</label>
                    <input 
                      type="text" 
                      value={adminUsernameInput}
                      onChange={e => setAdminUsernameInput(e.target.value)}
                      className="w-full mt-1 p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-all font-medium"
                      placeholder="admin"
                    />
                 </div>
                 <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Senha</label>
                    <input 
                      type="password" 
                      value={adminPasswordInput}
                      onChange={e => setAdminPasswordInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAdminLogin();
                        }
                      }}
                      className="w-full mt-1 p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-all font-mono"
                      placeholder="********"
                    />
                 </div>
               </div>
               {showAdminError && <p className="text-red-500 text-xs font-bold text-left">Credenciais incorretas.</p>}
               <button
                 type="button"
                 onClick={handleAdminLogin}
                 className="w-full py-3 px-6 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold transition-all shadow-md active:scale-[0.98]"
               >
                 Entrar
               </button>
               <button onClick={() => setLoginForm('options')} className="text-sm font-bold text-slate-500 hover:text-slate-700 mt-2">Voltar</button>
             </div>
          )}

          {loginForm === 'guest' && (
             <div className="flex flex-col gap-3">
               <div className="text-left relative flex flex-col">
                 <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Senha de Acesso</label>
                 <div className="relative mt-1">
                   <input 
                     type={showGuestPassword ? "text" : "password"} 
                     value={guestPasswordInput}
                     onChange={e => setGuestPasswordInput(e.target.value)}
                     onKeyDown={e => {
                       if (e.key === 'Enter') {
                         e.preventDefault();
                         handleGuestLogin();
                       }
                     }}
                     className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 transition-all font-mono pr-12"
                     placeholder="********"
                   />
                   <button
                     type="button"
                     onClick={() => setShowGuestPassword(!showGuestPassword)}
                     className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                   >
                     {showGuestPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                   </button>
                 </div>
               </div>
               {showGuestError && <p className="text-red-500 text-xs font-bold text-left">Senha incorreta.</p>}
               <button
                 type="button"
                 onClick={handleGuestLogin}
                 className="w-full py-3 px-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold transition-all shadow-md active:scale-[0.98]"
               >
                 Acessar
               </button>
               <button onClick={() => setLoginForm('options')} className="text-sm font-bold text-slate-500 hover:text-slate-700 mt-2">Voltar</button>
             </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("min-h-screen bg-slate-100 text-slate-800 flex flex-col font-sans selection:bg-indigo-100", reportStudent && "print:bg-white")}>
      <Toaster position="top-right" />
      {/* Header */}
      <header className={cn("header-gradient text-white sticky top-0 z-40 px-4 py-3 shadow-lg", reportStudent && "print:hidden")}>
        <div className="max-w-[1920px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="font-bold text-white text-md tracking-tight leading-none mb-1 uppercase">Controle Acadêmico - 2026</h1>
              <p className="text-[9px] text-slate-300 font-medium uppercase tracking-[0.2em]">Frequência e Material Didático</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Class Tabs */}
            <div className="flex items-center gap-1 bg-black/20 p-1 rounded-lg border border-white/10 overflow-x-auto scrollbar-hide">
              {classesList.map((cls) => (
                <button
                  key={cls}
                  id={`tab-${cls}`}
                  onClick={() => setActiveClass(cls)}
                  className={cn(
                    "px-3 py-1.5 rounded text-[10px] font-bold whitespace-nowrap transition-all duration-200",
                    activeClass === cls 
                      ? "bg-white text-slate-900 shadow-sm" 
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  )}
                >
                  {cls}
                </button>
              ))}
              {(adminMode || user) && (
                <button
                  onClick={() => setShowManageClasses(true)}
                  className="px-2 py-1.5 rounded text-white/50 hover:text-white hover:bg-white/10 transition-colors ml-1"
                  title="Gerenciar Turmas"
                >
                  <Edit2 size={12} />
                </button>
              )}
            </div>

            {/* Stage Tabs */}
            <div className="flex items-center gap-1 bg-black/20 p-1 rounded-lg border border-white/10">
              {STAGES.map((stage) => (
                <button
                  key={stage.id}
                  onClick={() => setActiveStage(stage.id)}
                  className={cn(
                    "px-3 py-1.5 rounded text-[10px] font-bold transition-all duration-200",
                    activeStage === stage.id
                      ? "bg-emerald-500 text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  )}
                >
                  {stage.name}
                </button>
              ))}
            </div>

            {/* Points Config */}
            {adminMode && (
              <div className="flex items-center gap-2 bg-black/20 p-1 rounded-lg border border-white/10">
                <span className="text-[9px] font-bold text-slate-400 pl-2 uppercase">Pontos:</span>
                <select 
                  value={maxPoints}
                  onChange={(e) => setMaxPoints(Number(e.target.value))}
                  className="bg-transparent text-[10px] font-bold text-white border-none cursor-pointer focus:ring-0 pr-6"
                >
                  <option value={2} className="bg-slate-800">2 pts</option>
                  <option value={3} className="bg-slate-800">3 pts</option>
                </select>
              </div>
            )}
            
            {/* View Mode Selector (For Admin) */}
            {adminMode && (
              <div className="flex items-center gap-2 bg-black/20 p-1 rounded-lg border border-white/10">
                <span className="text-[9px] font-bold text-slate-400 pl-2 uppercase">Visão:</span>
                <select 
                  value={viewMode}
                  onChange={(e) => setViewMode(e.target.value)}
                  className="bg-transparent text-[10px] font-bold text-white border-none cursor-pointer focus:ring-0 pr-6 uppercase max-w-[120px] truncate"
                >
                  <option value="consolidado" className="bg-slate-800">Consolidado</option>
                  {teachers.map(t => (
                    <option key={t.uid} value={t.uid} className="bg-slate-800">{t.name}</option>
                  ))}
                </select>
              </div>
            )}
           
           {/* View Mode Selector (For Guest) */}
            {guestMode && (
              <div className="flex items-center gap-2 bg-black/20 p-1 rounded-lg border border-white/10">
                <span className="text-[9px] font-bold text-slate-400 pl-2 uppercase">Visão:</span>
                <select 
                  value={viewMode}
                  onChange={(e) => setViewMode(e.target.value)}
                  className="bg-transparent text-[10px] font-bold text-white border-none cursor-pointer focus:ring-0 pr-6 uppercase max-w-[120px] truncate"
                >
                  <option value="consolidado" className="bg-slate-800">Consolidado</option>
                  {teachers.map(t => (
                    <option key={t.uid} value={t.uid} className="bg-slate-800">{t.name}</option>
                  ))}
                </select>
              </div>
            )}

          </div>

          <div className="flex items-center gap-4 pl-4 border-l border-white/20">
            {adminMode && (
              <>
                <button 
                  onClick={() => setShowSettings(true)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-indigo-500/20 hover:bg-indigo-500/40 rounded border border-indigo-400/30 text-[10px] font-bold transition-all text-indigo-100"
                >
                  <Settings size={14} />
                  CONFIGURAÇÕES
                </button>
              </>
            )}
            {(adminMode || user) && (
                <button 
                  onClick={() => setShowImport(true)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded border border-white/20 text-[10px] font-bold transition-all"
                >
                  <Upload size={14} />
                  IMPORTAR ALUNOS
                </button>
            )}
            {user?.photoURL && (
              <img src={user.photoURL} alt="Avatar" className="w-8 h-8 rounded border border-white/20" />
            )}
            <button 
              id="logout-btn"
              onClick={handleLogout}
              className="p-1 px-2 text-[10px] font-bold border border-white/20 rounded hover:bg-white/10 transition-all text-white/70"
            >
              SAIR
            </button>
          </div>
        </div>
      </header>

      {/* Import Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <div>
                <hgroup>
                  <h3 className="font-bold text-slate-800 uppercase tracking-tight">Importar Alunos - {activeClass}</h3>
                  <p className="text-[10px] text-slate-500 font-medium uppercase">Cole os nomes um por linha (Coluna A)</p>
                </hgroup>
              </div>
              <button onClick={() => setShowImport(false)} title="Fechar" className="text-red-400 hover:text-red-600 transition-colors bg-transparent hover:bg-red-50 rounded-md p-1">
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <div className="p-6 flex-1">
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Nome do Aluno 1&#10;Nome do Aluno 2&#10;Nome do Aluno 3..."
                className="w-full h-64 p-4 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-800 focus:border-transparent resize-none font-sans"
              />
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
              <button 
                onClick={() => setShowImport(false)}
                className="px-6 py-2 text-xs font-bold text-slate-500 hover:text-slate-700 transition-all"
              >
                CANCELAR
              </button>
              <button 
                onClick={handleImport}
                disabled={initializing || !importText.trim()}
                className="px-8 py-2 bg-slate-800 text-white rounded font-bold text-xs hover:bg-slate-700 disabled:opacity-50 transition-all"
              >
                {initializing ? "IMPORTANDO..." : "IMPORTAR AGORA"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guest Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <hgroup>
                <h3 className="font-bold text-slate-800 uppercase tracking-tight">Configurações Gerais</h3>
                <p className="text-[10px] text-slate-500 font-medium uppercase">Gerenciar sistema</p>
              </hgroup>
              <button onClick={() => setShowSettings(false)} title="Fechar" className="text-red-400 hover:text-red-600 transition-colors bg-transparent hover:bg-red-50 rounded-md p-1">
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <div className="p-6 flex flex-col gap-6 text-center">
              
              {/* Coordination Limit Setting */}
              <div className="text-left flex flex-col gap-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center justify-between">
                  <span>Alerta de Coordenação</span>
                  <span className="text-slate-400">({coordinationLimit} registros)</span>
                </label>
                <p className="text-xs text-slate-500 mb-2">Defina com quantos registros de faltas o aluno recebe o status de Coordenação, e passa a ser destacado no sistema.</p>
                <input
                  type="range"
                  min="1"
                  max="10"
                  step="1"
                  value={coordinationLimit}
                  onChange={async (e) => {
                    const val = parseInt(e.target.value);
                    setCoordinationLimit(val);
                    if (user) {
                      await setDoc(doc(db, 'settings', 'general'), { coordinationLimit: val }, { merge: true });
                    }
                  }}
                  className="w-full accent-indigo-600"
                />
                <div className="flex justify-between text-[10px] font-bold text-slate-400">
                  <span>1</span>
                  <span>5</span>
                  <span>10</span>
                </div>
              </div>

              <hr className="border-slate-100" />

              {/* Custom Holidays Setting */}
              <div className="text-left flex flex-col gap-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center justify-between">
                  <span>Feriados Personalizados</span>
                </label>
                <p className="text-xs text-slate-500 mb-2">Adicione datas para serem consideradas feriados escolares em toda a rede.</p>
                
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={newHolidayDate}
                    onChange={(e) => setNewHolidayDate(e.target.value)}
                    className="flex-1 p-2 border border-slate-200 rounded text-sm focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-all font-sans"
                  />
                  <button
                    onClick={async () => {
                      if (!newHolidayDate) return;
                      const newList = [...customHolidays, newHolidayDate];
                      if (user || adminMode) {
                        try {
                          await setDoc(doc(db, 'settings', 'general'), { customHolidays: newList }, { merge: true });
                          setNewHolidayDate("");
                        } catch (err) {
                           console.error(err);
                           alert("Erro ao adicionar o feriado. Sua sessão não tem permissão de escrita");
                        }
                      }
                    }}
                    disabled={!newHolidayDate || (!user && !adminMode) || customHolidays.includes(newHolidayDate)}
                    className="px-4 py-2 bg-indigo-600 text-white rounded font-bold text-xs hover:bg-indigo-700 disabled:opacity-50 transition-all"
                  >
                    Adicionar
                  </button>
                </div>
                
                {customHolidays.length > 0 && (
                  <div className="mt-2 flex flex-col gap-1 max-h-32 overflow-y-auto">
                    {customHolidays.slice().sort().map(holiday => (
                      <div key={holiday} className="flex justify-between items-center p-2 bg-slate-50 border border-slate-100 rounded">
                        <span className="text-xs font-bold text-slate-700">{format(parseISO(holiday), 'dd/MM/yyyy')}</span>
                        <button
                          onClick={async () => {
                            const newList = customHolidays.filter(h => h !== holiday);
                            if (user || adminMode) {
                              try {
                                await setDoc(doc(db, 'settings', 'general'), { customHolidays: newList }, { merge: true });
                              } catch (err) {
                                console.error(err);
                                alert("Erro ao remover o feriado. Sua sessão não tem permissão de escrita");
                              }
                            }
                          }}
                          className="text-red-400 hover:text-red-600 transition-colors"
                          title="Remover feriado"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <hr className="border-slate-100" />

              {/* Guest Access Setting */}
              <div className="flex flex-col gap-3">
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-left mt-1">Acesso de Visitante</h4>
                <p className="text-xs text-slate-600 font-medium text-left">
                  Crie ou veja a senha que permite o acesso aos dados dessa escola apenas no modo de visualização.
                </p>
                
                <div className="p-3 bg-slate-100 rounded-lg flex flex-col items-center justify-center border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1 mt-1">Senha Atual</span>
                  {globalGuestPassword ? (
                    <div className="flex items-center gap-3">
                      <span className="text-xl font-mono font-black text-slate-900 tracking-widest">{globalGuestPassword}</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(globalGuestPassword);
                          setCopiedPassword(true);
                          setTimeout(() => setCopiedPassword(false), 2000);
                        }}
                        className="p-1.5 bg-white text-slate-500 hover:text-indigo-600 rounded shadow-sm border border-slate-200 transition-colors flex items-center justify-center relative w-8 h-8"
                        title="Copiar senha"
                      >
                        {copiedPassword ? <Check size={16} className="text-green-500" /> : <Copy size={16} />}
                        {copiedPassword && (
                          <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] font-bold px-2 py-1 rounded shadow-lg whitespace-nowrap">
                            Copiado!
                          </span>
                        )}
                      </button>
                    </div>
                  ) : (
                    <span className="text-sm font-bold text-slate-400 italic">Nenhuma senha gerada</span>
                  )}
                </div>

                <button 
                  onClick={generateAndSaveGuestPassword}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold transition-all shadow-md active:scale-[0.98] text-sm"
                >
                  GERAR NOVA SENHA
                </button>
              </div>

              <hr className="border-slate-100" />
              
              {/* Danger Zone */}
              <div className="text-left flex flex-col gap-2">
                <label className="text-[10px] font-bold text-red-500 uppercase tracking-widest flex items-center justify-between">
                  <span>Zona de Perigo</span>
                </label>
                <p className="text-xs text-slate-500 mb-2">Exclui todos os alunos e registros permanentemente do banco de dados para evitar conflitos.</p>
                {!showConfirmDeleteAll ? (
                  <button
                    onClick={() => setShowConfirmDeleteAll(true)}
                    className="w-full py-2 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs uppercase tracking-wider rounded-md border border-red-200 transition-colors"
                  >
                    Excluir Todos os Alunos
                  </button>
                ) : (
                  <div className="bg-red-100 p-3 rounded border border-red-200 flex flex-col gap-2">
                    <span className="text-xs font-bold text-red-800 text-center">TEM CERTEZA? ISSO EXCLUIRÁ TODAS AS TURMAS E DADOS!</span>
                    <div className="flex gap-2">
                      <button
                        onClick={deleteAllStudentsInDatabase}
                        disabled={initializing}
                        className="flex-1 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] rounded transition-colors disabled:opacity-50"
                      >
                        {initializing ? 'Excluindo...' : 'SIM, EXCLUIR TUDO'}
                      </button>
                      <button
                        onClick={() => setShowConfirmDeleteAll(false)}
                        disabled={initializing}
                        className="flex-1 py-1.5 bg-white text-slate-700 font-bold text-[10px] rounded border border-slate-300 hover:bg-slate-50 transition-colors"
                      >
                        NÃO, CANCELAR
                      </button>
                    </div>
                  </div>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <hgroup>
                <h3 className="font-bold text-slate-800 uppercase tracking-tight">Editar Aluno</h3>
                <p className="text-[10px] text-slate-500 font-medium uppercase">{editingStudent.className}</p>
              </hgroup>
              <button onClick={() => setEditingStudent(null)} title="Fechar" className="text-red-400 hover:text-red-600 transition-colors bg-transparent hover:bg-red-50 rounded-md p-1">
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <div className="p-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Nome do Aluno</label>
                <input 
                  type="text" 
                  value={editingStudentName}
                  onChange={e => setEditingStudentName(e.target.value)}
                  className="w-full p-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-between items-center">
              {adminMode ? (
                <button 
                  onClick={() => deleteStudent(editingStudent.id)}
                  className="flex items-center gap-1.5 px-3 py-2 text-red-600 hover:bg-red-50 rounded-md font-bold text-[11px] uppercase tracking-wider transition-colors"
                >
                  <Trash2 size={14} /> Deletar
                </button>
              ) : (
                <div></div>
              )}
              <div className="flex gap-2">
                <button 
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 text-slate-500 hover:bg-slate-200 rounded font-bold text-xs transition-all"
                >
                  CANCELAR
                </button>
                <button 
                  onClick={updateStudentName}
                  disabled={!editingStudentName.trim() || editingStudentName === editingStudent.name}
                  className="px-6 py-2 bg-indigo-600 text-white rounded font-bold text-xs hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-sm"
                >
                  SALVAR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manage Classes Modal */}
      {showManageClasses && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col h-full max-h-[80vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
              <hgroup>
                <h3 className="font-bold text-slate-800 uppercase tracking-tight">Gerenciar Turmas</h3>
                <p className="text-[10px] text-slate-500 font-medium uppercase">Adicionar, renomear ou remover turmas</p>
              </hgroup>
              <button onClick={() => setShowManageClasses(false)} title="Fechar" className="text-red-400 hover:text-red-600 transition-colors bg-transparent hover:bg-red-50 rounded-md p-1">
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            
            <div className="p-6 border-b border-slate-100 bg-white shrink-0">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 block">Nova Turma</label>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  value={newClassName}
                  onChange={e => setNewClassName(e.target.value)}
                  placeholder="Nome da turma..."
                  className="flex-1 p-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  onKeyDown={e => e.key === 'Enter' && addClass()}
                />
                <button 
                  onClick={addClass}
                  disabled={!newClassName.trim() || classesList.includes(newClassName.trim())}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-bold text-xs hover:bg-indigo-700 disabled:opacity-50 transition-all flex items-center gap-1.5"
                >
                  <Plus size={16} /> ADICIONAR
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
              <div className="flex flex-col gap-2">
                {classesList.map(cls => (
                  <div key={cls} className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-lg shadow-sm">
                    {editingClass?.oldName === cls ? (
                      <div className="flex flex-1 items-center gap-2 mr-2">
                        <input 
                          type="text" 
                          autoFocus
                          value={editingClass.newName}
                          onChange={e => setEditingClass({ ...editingClass, newName: e.target.value })}
                          className="flex-1 p-1.5 text-sm border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          onKeyDown={e => e.key === 'Enter' && renameClass()}
                        />
                        <button onClick={renameClass} className="text-emerald-600 hover:bg-emerald-50 p-1.5 rounded transition-colors title='Salvar'">
                          <Check size={16} />
                        </button>
                        <button onClick={() => setEditingClass(null)} className="text-slate-400 hover:bg-slate-50 p-1.5 rounded transition-colors title='Cancelar'">
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="font-bold text-slate-700 text-sm">{cls}</span>
                        <div className="flex items-center gap-1">
                          <button 
                            onClick={() => setEditingClass({ oldName: cls, newName: cls })}
                            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
                            title="Renomear turma"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button 
                            onClick={() => deleteClass(cls)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                            title="Deletar turma"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
            
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className={cn("flex-1 p-2 md:p-3 overflow-hidden flex flex-col", reportStudent && "print:hidden")}>
        {students.length > 0 && students.some(s => s.unacknowledgedStrikes! >= coordinationLimit) && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-3 flex flex-col gap-2 shrink-0">
            <div className="flex items-center gap-2 text-red-600 font-bold">
              <AlertTriangle size={16} />
              <span className="text-[10px] uppercase tracking-widest">Alertas de Coordenação ({activeClass})</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {students.filter(s => s.unacknowledgedStrikes! >= coordinationLimit).map(s => (
                <button 
                  key={s.id}
                  onClick={() => acknowledgeWarning(s.id)}
                  disabled={!adminMode && !user}
                  title="Clique para reconhecer o alerta e reiniciar a contagem"
                  className={cn(
                    "alert-coordination transition-opacity text-[10px] px-2 py-1 rounded flex items-center gap-1 shadow-sm",
                    adminMode || user ? "cursor-pointer hover:opacity-80" : "cursor-default opacity-80"
                  )}
                >
                  {s.name} ({s.bookStrikes} ocorrências no total) - Ciente
                </button>
              ))}
            </div>
          </div>
        )}

        {students.length === 0 && !initializing ? (
              <div className="flex-1 flex flex-col items-center justify-center p-12 bg-white rounded-xl border border-slate-200 m-2 shadow-sm">
                <UserIcon className="w-16 h-16 text-slate-200 mb-4" />
                <h2 className="text-xl font-bold text-slate-800 mb-2 uppercase tracking-tight">Grade de Alunos Vazia</h2>
                <p className="text-slate-500 mb-8 max-w-xs text-center text-xs font-medium uppercase tracking-tighter">
                  Inicie a grade para <span className="font-bold text-slate-800">{activeClass}</span> ou use a ferramenta de importação no topo.
                </p>
                {(adminMode || user) && (
                  <button
                    id="init-class-btn"
                    onClick={initializeClass}
                    className="px-8 py-2.5 bg-slate-800 text-white hover:bg-slate-700 rounded font-bold text-xs transition-all shadow-sm"
                  >
                    CARREGAR LISTA PADRÃO
                  </button>
                )}
              </div>
            ) : (
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden flex flex-col h-full shadow-sm">
            {/* Toolbar & Legend */}
            <div className="px-6 py-3 border-b border-slate-100 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4 text-[10px]">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded bg-emerald-100 border border-emerald-200" />
                  <span className="font-bold text-slate-500 uppercase tracking-tighter">FEITO (PADRÃO)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded bg-rose-100 border border-rose-200" />
                  <span className="font-bold text-slate-500 uppercase tracking-tighter">N. FEITO / N. TROUXE</span>
                </div>
              </div>
              
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                    <Search size={14} className="text-slate-400" />
                  </div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar aluno..."
                    className="pl-8 pr-4 py-1.5 w-full md:w-64 border border-slate-200 rounded-md text-xs focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none transition-all placeholder:text-slate-400"
                  />
                </div>
                
                <button
                  onClick={() => {
                    setBulkMode(!bulkMode);
                    if (bulkMode) setSelectedCells(new Set()); // clear on exit
                  }}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 border rounded-md text-[10px] font-bold uppercase transition-all shadow-sm",
                    bulkMode ? "bg-indigo-100 border-indigo-300 text-indigo-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  <CheckSquare size={14} />
                  <span>{bulkMode ? 'Sair Seleção' : 'Selecionar'}</span>
                </button>

                {bulkMode && selectedCells.size > 0 && (
                  <button
                    onClick={() => setShowBulkEditModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white border border-indigo-700 hover:bg-indigo-700 rounded-md text-[10px] font-bold uppercase transition-all shadow-sm"
                  >
                    <Edit3 size={14} />
                    <span>Editar ({selectedCells.size})</span>
                  </button>
                )}

                <button
                  onClick={() => setMainView(mainView === 'summary' ? 'table' : 'summary')}
                  className={cn("flex items-center gap-1.5 px-3 py-1.5 border rounded-md text-[10px] font-bold uppercase transition-all shadow-sm", mainView === 'summary' ? "bg-indigo-100 border-indigo-300 text-indigo-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50")}
                  title="Resumo de Infrações"
                >
                  <BarChart2 size={14} />
                  <span>{mainView === 'summary' ? 'Ver Tabela' : 'Resumo'}</span>
                </button>

                <button
                  onClick={exportToCSV}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 rounded-md text-[10px] font-bold uppercase transition-all shadow-sm"
                  title="Exportar para CSV"
                >
                  <Download size={14} />
                  <span>Exportar CSV</span>
                </button>

                <div className="flex items-center gap-4 text-[9px] font-bold text-slate-400 pl-2 border-l border-slate-200">
                  <div className="hidden lg:flex items-center gap-1">
                     <Calculator size={12} />
                     <span>CÁLCULO AUTOMÁTICO</span>
                  </div>
                  <div className="px-2 py-0.5 bg-slate-200 rounded text-slate-600">
                    {dates.length} DIAS NA ETAPA
                  </div>
                </div>
              </div>
            </div>

            {mainView === 'table' ? (
              <div className="overflow-auto flex-1 custom-scrollbar">
                <table className="w-full border-collapse min-w-[2000px] text-[11px]">
                  <thead className="sticky top-0 z-30 bg-slate-50">
                    <tr className="border-b border-slate-200">
                      <th className="sticky left-0 z-40 bg-slate-50 p-3 text-left border-r border-slate-200 min-w-[320px] shadow-[2px_0_5px_rgba(0,0,0,0.05)]">
                        <span className="text-slate-600 font-bold uppercase tracking-widest text-[9px]">Estudante ({activeClass})</span>
                      </th>
                      <th className="p-2 text-center border-r border-slate-100 w-[80px] bg-indigo-50/30">
                         <span className="text-indigo-600 font-bold uppercase tracking-widest text-[8px] block">Nota</span>
                         <span className="text-[10px] font-black text-indigo-900">Total</span>
                      </th>
                      <th className="p-2 text-center border-r border-slate-100 w-[80px] bg-slate-50/50">
                         <span className="text-slate-500 font-bold uppercase tracking-widest text-[8px]">Ocorr.</span>
                         <span className="text-[10px] font-black text-slate-800">Livro</span>
                      </th>
                      <th className="p-2 text-left border-r border-slate-200 w-[140px] bg-slate-50/50">
                         <span className="text-slate-500 font-bold uppercase tracking-widest text-[8px]">Situação</span>
                      </th>
                      {dates.map((date) => (
                        <th 
                          key={date.toISOString()} 
                          className={cn(
                            "p-2 text-center border-r border-slate-100 min-w-[120px] font-medium transition-colors",
                            isHoliday(date, customHolidays) ? "bg-amber-50 text-amber-700" : "text-slate-500"
                          )}
                        >
                          <div className="text-[9px] font-bold uppercase opacity-60 leading-none mb-0.5">
                            {format(date, 'EEE', { locale: ptBR })}
                          </div>
                          <div className="font-bold text-[10px] leading-none text-slate-700">
                            {format(date, 'dd/MM')}
                          </div>
                          {isHoliday(date, customHolidays) && <div className="text-[7px] font-bold text-amber-500 uppercase mt-0.5">{getHolidayReason(date, customHolidays)}</div>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[10px]">
                    {displayStudents.map((student) => {
                      const studentRecords = records.filter(r => r.studentId === student.id);
                      const isCoordination = student.unacknowledgedStrikes! >= coordinationLimit;
                      const points = calculatePoints(student.id);

                      return (
                        <tr key={student.id} className={cn(
                          "group transition-all", 
                          isCoordination ? "bg-red-100/90 hover:bg-red-200/80 shadow-[inset_0_2px_4px_rgba(239,68,68,0.1)] border-y border-red-200 relative z-10" : 
                          student.unacknowledgedStrikes! > 0 ? "bg-amber-50/40 hover:bg-amber-50/70" : "hover:bg-slate-50"
                        )}>
                          <td className={cn(
                            "sticky left-0 z-20 p-2 pl-4 border-r border-slate-200 font-bold whitespace-nowrap shadow-[2px_0_5px_rgba(0,0,0,0.05)] transition-colors",
                            isCoordination ? "bg-red-100/95 group-hover:bg-red-200/90 text-red-900 shadow-[inset_0_2px_4px_rgba(239,68,68,0.1)]" : 
                            student.unacknowledgedStrikes! > 0 ? "bg-amber-50 group-hover:bg-amber-100/50 text-slate-700" : "bg-slate-50 group-hover:bg-slate-100 text-slate-700 font-medium"
                          )}>
                            <div className="flex items-center justify-between gap-2 group/name">
                              <span>{student.name}</span>
                              <div className="flex items-center gap-1 opacity-0 group-hover/name:opacity-100 focus-within:opacity-100 transition-opacity">
                                {(adminMode || user) && (
                                  <button 
                                    onClick={() => {
                                      setEditingStudent(student);
                                      setEditingStudentName(student.name);
                                    }}
                                    className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded border border-slate-200 transition-colors"
                                    title="Editar Aluno"
                                  >
                                    <Edit2 size={12} strokeWidth={2.5} />
                                  </button>
                                )}
                                <button 
                                  onClick={() => {
                                    setReportStudent(student);
                                    setReportPeriod('stage');
                                  }}
                                  className="flex items-center gap-1.5 p-1.5 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded border border-indigo-200/50 transition-colors"
                                  title="Gerar Relatório do Aluno"
                                >
                                  <FileText size={12} strokeWidth={2.5} />
                                  <span className="text-[9px] uppercase tracking-wider font-bold">Relatório</span>
                                </button>
                              </div>
                            </div>
                          </td>

                          <td className={cn(
                            "p-2 text-center border-r border-slate-100",
                            isCoordination ? "bg-transparent text-red-900 shadow-[inset_1px_0_0_rgba(239,68,68,0.2)]" : "bg-indigo-50/20"
                          )}>
                            <span className={cn(
                              "font-black text-xs",
                              points >= maxPoints * 0.6 
                                ? (isCoordination ? "text-red-700" : "text-indigo-600") 
                                : "text-rose-500"
                            )}>
                              {points.toString().replace('.', ',')}
                            </span>
                          </td>
                          
                          <td className={cn(
                            "p-2 text-center border-r border-slate-100 font-mono",
                            isCoordination ? "bg-transparent shadow-[inset_1px_0_0_rgba(239,68,68,0.2)]" : "bg-slate-50"
                          )}>
                            <span className={cn(
                              "font-bold",
                              student.bookStrikes >= coordinationLimit ? "text-red-600" : student.bookStrikes > 0 ? "text-amber-600" : "text-slate-300"
                            )}>
                              {student.bookStrikes}
                            </span>
                          </td>

                          <td className={cn(
                            "p-2 border-r border-slate-200 px-2",
                            isCoordination ? "bg-transparent shadow-[inset_1px_0_0_rgba(239,68,68,0.2)]" : "bg-slate-50"
                          )}>
                            {isCoordination ? (
                              <button 
                                onClick={() => acknowledgeWarning(student.id)}
                                disabled={!user && !adminMode}
                                title="Clique para reconhecer o alerta e reiniciar a contagem"
                                className={cn(
                                  "w-full alert-coordination text-[8px] px-1.5 py-0.5 rounded text-center tracking-tighter leading-tight flex items-center justify-center gap-1 transition-opacity",
                                  (user || adminMode) ? "cursor-pointer hover:opacity-80" : "cursor-default opacity-80"
                                )}
                              >
                                <AlertTriangle size={10} />
                                COORDENAÇÃO
                              </button>
                            ) : student.unacknowledgedStrikes! > 0 ? (
                              <span className="text-[9px] text-amber-600 font-bold italic tracking-tighter block text-center">
                                {student.unacknowledgedStrikes} REGISTRO{student.unacknowledgedStrikes! > 1 ? 'S' : ''}
                              </span>
                            ) : (
                              <span className="text-[9px] text-emerald-600 font-medium uppercase tracking-widest block text-center">Regular</span>
                            )}
                          </td>

                          {dates.map((date) => {
                            const dateStr = format(date, 'yyyy-MM-dd');
                            
                            let record;
                            if (viewMode === 'consolidado') {
                              const dayRecords = studentRecords.filter(r => r.date === dateStr);
                              if (dayRecords.length > 0) {
                                record = { ...dayRecords[0] };
                                let allInfs: string[] = [];
                                
                                dayRecords.forEach(dr => {
                                  let infs = dr.infractions || [];
                                  if (!dr.infractions) {
                                    if (dr.homework === 'nao_feito') infs.push('para_casa');
                                    if (dr.book === 'nao_trouxe') infs.push('material');
                                  }
                                  allInfs = [...allInfs, ...infs];
                                });
                                
                                record.infractions = Array.from(new Set(allInfs));
                              }
                            } else {
                              record = studentRecords.find(r => r.date === dateStr);
                            }
                            
                            const isH = isHoliday(date, customHolidays);

                            return (
                              <td key={dateStr} className={cn(
                                "p-1 border-r border-slate-100", 
                                isH ? (isCoordination ? "bg-red-500/10" : "bg-amber-50/50") : ""
                              )}>
                                {isH ? (
                                  <div className="text-center font-mono text-[9px] text-amber-400/50 italic py-1 tracking-widest">--</div>
                                ) : (
                                  <div 
                                    className={cn("flex w-full items-center justify-center p-1 relative z-20 rounded transition-all cursor-pointer", bulkMode ? (selectedCells.has(`${student.id}_${dateStr}`) ? "ring-2 ring-indigo-500 bg-indigo-50" : "hover:bg-slate-200") : "")}
                                    onClick={() => {
                                      if (bulkMode) toggleCellSelection(student.id, dateStr);
                                    }}
                                  >
                                    <div className={cn("w-full transition-opacity", bulkMode ? "pointer-events-none opacity-80" : "")}>
                                      <RecordCell 
                                        studentId={student.id} 
                                        date={dateStr} 
                                        record={record} 
                                        onUpdate={updateInfractions}
                                        readOnly={!adminMode && !user}
                                        isCritical={student.bookStrikes >= coordinationLimit}
                                      />
                                    </div>
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-auto flex-1 custom-scrollbar p-6 bg-slate-50">
                <InfractionsSummary students={displayStudents} records={records} dates={dates} />
              </div>
            )}
          </div>
        )}
      </main>

      <footer className={cn("px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row justify-between items-center text-[9px] text-slate-500 gap-2 shrink-0", reportStudent && "print:hidden")}>
        <div className="flex gap-6 uppercase font-bold tracking-widest">
          <div className="flex items-center gap-1">
             <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
             <span>Sincronizado</span>
          </div>
          <p>Visão: <span className="text-slate-800">{adminMode ? (viewMode === 'consolidado' ? "ADMIN / GERAL" : "ADMIN / PROFESSOR") : (user?.displayName || "VISITANTE")}</span></p>
          <p>Etapa: <span className="text-slate-800">{STAGES.find(s => s.id === activeStage)?.name}</span></p>
        </div>
        <p className="italic font-bold text-slate-400">DOCENTE DIGITAL v2.0</p>
      </footer>

      {/* Bulk Edit Modal */}
      {showBulkEditModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden text-center">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <hgroup>
                <h3 className="font-bold text-slate-800 uppercase tracking-tight text-left">Edição em Lote</h3>
                <p className="text-[10px] text-slate-500 font-medium uppercase text-left">{selectedCells.size} registros selecionados</p>
              </hgroup>
              <button onClick={() => setShowBulkEditModal(false)} title="Fechar" className="text-red-400 hover:text-red-600 transition-colors bg-transparent hover:bg-red-50 rounded-md p-1">
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            
            <div className="p-6 flex flex-col gap-4 text-left">
              <p className="text-sm text-slate-600 mb-2">Selecione as infrações que deseja aplicar a <strong>todos</strong> os registros selecionados.</p>
              
              <div className="grid grid-cols-1 gap-2 overflow-y-auto max-h-[40vh] custom-scrollbar">
                {INFRACTIONS_LIST.map(inf => {
                  return (
                    <button
                      key={inf.id}
                      onClick={() => applyBulkInfractions([inf.id])}
                      className="px-4 py-3 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-left transition-colors flex items-center gap-3"
                    >
                      <div className="w-4 h-4 rounded-full border border-slate-300 flex-shrink-0" />
                      <span className="font-bold text-slate-700 text-sm leading-tight">{inf.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 pt-4 border-t border-slate-100">
                <button
                   onClick={() => applyBulkInfractions([])}
                   className="w-full px-4 py-3 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg font-bold text-sm transition-colors text-center uppercase tracking-wide"
                >
                  Definir como Regular (Remover tudo)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Student Report Modal */}
      {reportStudent && (
        <StudentReportModal
          student={reportStudent}
          records={filteredRecords}
          activeClass={activeClass}
          activeStage={activeStage}
          period={reportPeriod}
          setPeriod={setReportPeriod}
          onClose={() => setReportStudent(null)}
        />
      )}
    </div>
  );
}

function InfractionsSummary({ students, records, dates }: { students: Student[], records: RecordData[], dates: Date[] }) {
  const [sortField, setSortField] = useState<string>('name');
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  const stageDateStrings = new Set(dates.map(d => format(d, 'yyyy-MM-dd')));

  const summaryData = useMemo(() => {
    return students.map(student => {
      const studentRecords = records.filter(r => r.studentId === student.id && stageDateStrings.has(r.date));
      const counts: Record<string, number> = {};
      INFRACTIONS_LIST.forEach(inf => counts[inf.id] = 0);
      
      let totalInfractions = 0;
      
      studentRecords.forEach(r => {
        if (r.infractions && r.infractions.length > 0) {
          r.infractions.forEach(infId => {
            if (counts[infId] !== undefined) {
              counts[infId]++;
              totalInfractions++;
            }
          });
        } else {
           if (r.homework === 'nao_feito') {
             counts['para_casa']++;
             totalInfractions++;
           }
           if (r.book === 'nao_trouxe') {
             counts['material']++;
             totalInfractions++;
           }
        }
      });
      
      return {
        student,
        counts,
        totalInfractions
      };
    }).sort((a, b) => {
      if (sortField === 'name') {
        const cmp = a.student.name.localeCompare(b.student.name);
        return sortAsc ? cmp : -cmp;
      } else if (sortField === 'total') {
        return sortAsc ? a.totalInfractions - b.totalInfractions : b.totalInfractions - a.totalInfractions;
      } else {
        const valA = a.counts[sortField] || 0;
        const valB = b.counts[sortField] || 0;
        return sortAsc ? valA - valB : valB - valA;
      }
    });
  }, [students, records, dates, sortField, sortAsc]);

  const toggleSort = (field: string) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false); // default descending for counts, maybe ascending for name
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th 
                className="p-3 font-bold uppercase tracking-widest text-[10px] cursor-pointer hover:bg-slate-100 min-w-[250px]"
                onClick={() => toggleSort('name')}
              >
                Estudante {sortField === 'name' && (sortAsc ? '↑' : '↓')}
              </th>
              <th 
                className="p-3 font-bold uppercase tracking-widest text-[10px] text-center cursor-pointer hover:bg-slate-100 border-x border-slate-200"
                onClick={() => toggleSort('total')}
              >
                Total Infrações {sortField === 'total' && (sortAsc ? '↑' : '↓')}
              </th>
              {INFRACTIONS_LIST.map(inf => (
                <th 
                  key={inf.id}
                  className="p-3 font-bold uppercase tracking-widest text-[10px] text-center cursor-pointer hover:bg-slate-100"
                  onClick={() => toggleSort(inf.id)}
                >
                  <div className="w-[100px] truncate mx-auto" title={inf.label}>{inf.label}</div>
                  {sortField === inf.id && (sortAsc ? '↑' : '↓')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {summaryData.map(({ student, counts, totalInfractions }) => (
              <tr key={student.id} className="hover:bg-slate-50 transition-colors">
                <td className="p-3 font-medium text-slate-800">{student.name}</td>
                <td className="p-3 text-center border-x border-slate-100 font-bold bg-slate-50">{totalInfractions}</td>
                {INFRACTIONS_LIST.map(inf => (
                  <td key={inf.id} className="p-3 text-center text-slate-600">
                    {counts[inf.id] > 0 ? (
                      <span className="inline-flex items-center justify-center min-w-[1.5rem] py-0.5 px-1.5 rounded-full bg-red-100 text-red-700 font-bold text-xs">
                        {counts[inf.id]}
                      </span>
                    ) : (
                      <span className="text-slate-300">-</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StudentReportModal({
  student,
  records,
  activeClass,
  activeStage,
  period,
  setPeriod,
  onClose
}: {
  student: Student,
  records: RecordData[],
  activeClass: string,
  activeStage: string,
  period: 'stage' | 'all',
  setPeriod: (p: 'stage' | 'all') => void,
  onClose: () => void
}) {
  const stageDates = useMemo(() => getClassesDatesForStage(activeStage).map(d => format(d, 'yyyy-MM-dd')), [activeStage]);

  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      if (r.studentId !== student.id || r.className !== activeClass) return false;
      if (period === 'stage' && !stageDates.includes(r.date)) return false;
      return true;
    });
  }, [records, student.id, period, stageDates, activeClass]);

  const stats = useMemo(() => {
    const s: Record<string, number> = {};
    INFRACTIONS_LIST.forEach(i => s[i.id] = 0);
    
    filteredRecords.forEach(r => {
      if (r.infractions) {
        r.infractions.forEach(i => {
          if (s[i] !== undefined) s[i]++;
        });
      } else {
        if (r.homework === 'nao_feito') s['para_casa'] = (s['para_casa'] || 0) + 1;
        if (r.book === 'nao_trouxe') s['material'] = (s['material'] || 0) + 1;
      }
    });
    return s;
  }, [filteredRecords]);

  const totalInfractions = Object.values(stats).reduce((a: number, b: number) => a + Number(b), 0);

  const generateFormalText = () => {
    const lines = [];
    const stageName = period === 'all' ? 'o ano letivo atual' : STAGES.find(s => s.id === activeStage)?.name;
    
    if (totalInfractions === 0) {
      lines.push(`Ao longo d${period === 'all' ? '' : 'a'} ${stageName}, o(a) aluno(a) demonstrou um excelente comportamento e comprometimento com as atividades propostas e as regras da escola.`);
      lines.push(`Parabenizamos o(a) estudante pela dedicação constante e pela atitude positiva no ambiente escolar.`);
    } else {
      lines.push(`Ao longo d${period === 'all' ? '' : 'a'} ${stageName}, observamos que o(a) aluno(a) apresentou um total de ${totalInfractions} ocorrência(s) de infrações às normas disciplinares estabelecidas em sala de aula.`);
      lines.push(`Conforme nossos registros, as ocorrências estão distribuídas da seguinte forma:`);
      
      INFRACTIONS_LIST.forEach(i => {
        if (stats[i.id] > 0) {
          const dates = filteredRecords
            .filter(r => (r.infractions && r.infractions.includes(i.id)) || (!r.infractions && ((i.id === 'para_casa' && r.homework === 'nao_feito') || (i.id === 'material' && r.book === 'nao_trouxe'))))
            .map(r => {
              // Parse date correctly, assuming 'yyyy-MM-dd'
              const [y, m, d] = r.date.split('-');
              return `${d}/${m}/${y}`;
            })
            .join(', ');
          lines.push(`- ${i.label}: ${stats[i.id]} vez(es) (Datas: ${dates})`);
        }
      });
      
      if (stats['material'] || stats['para_casa']) {
        lines.push(`Ressaltamos a importância do acompanhamento constante no que diz respeito às atividades complementares (Para Casa) e ao porte do material escolar, elementos fundamentais para o pleno desenvolvimento pedagógico do(a) estudante.`);
      }
      if (stats['conversa'] || stats['desrespeito'] || stats['ativ_sala'] || stats['celular']) {
        lines.push(`Salientamos também que a participação atenta, o foco e o bom comportamento orgânico em sala influenciam diretamente no processo de aprendizagem e na harmonia do ambiente escolar coletivo.`);
      }
    }
    
    lines.push(`Colocamo-nos à disposição para quaisquer esclarecimentos. Contamos firmemente com a parceria da família para a continuidade e aprimoramento do sucesso escolar do(a) nosso(a) aluno(a).`);

    return lines;
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-0 sm:p-4 print:p-0 print:block print:relative print:inset-auto print:bg-white">
      <div className="bg-white rounded-none sm:rounded-xl shadow-2xl w-full h-full sm:h-auto sm:max-h-[90vh] max-w-2xl flex flex-col print:h-auto print:max-h-none print:shadow-none print:rounded-none">
        
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 print:hidden shrink-0">
          <hgroup>
            <h3 className="font-bold text-slate-800 uppercase tracking-tight">Relatório de Aluno</h3>
            <p className="text-[10px] text-slate-500 font-medium uppercase">Visualização e Impressão</p>
          </hgroup>
          <button onClick={onClose} title="Fechar" className="text-red-400 hover:text-red-600 transition-colors bg-transparent hover:bg-red-50 rounded-md p-1">
            <X size={20} strokeWidth={2.5} />
          </button>
        </div>

        {/* Modal Actions */}
        <div className="px-6 py-4 flex flex-col sm:flex-row gap-4 justify-between items-center bg-slate-50 border-b border-slate-100 print:hidden shrink-0">
          <div className="flex items-center bg-slate-200/50 p-1 rounded-lg">
            <button 
              onClick={() => setPeriod('stage')}
              className={cn("px-4 py-1.5 text-xs font-bold rounded transition-all", period === 'stage' ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700")}
            >
              ETAPA ATUAL
            </button>
            <button 
              onClick={() => setPeriod('all')}
              className={cn("px-4 py-1.5 text-xs font-bold rounded transition-all", period === 'all' ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700")}
            >
              GERAL (ANO COMPLETO)
            </button>
          </div>
          <button 
            onClick={() => window.print()}
            className="flex items-center gap-2 px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded font-bold text-xs transition-all shadow-md"
          >
            <Printer size={16} />
            IMPRIMIR / EXPORTAR PDF
          </button>
        </div>

        {/* Printable Area */}
        <div className="p-8 print:p-0 flex-1 overflow-y-auto bg-white text-slate-800 font-sans">
          {/* Header */}
          <div className="text-center mb-8 border-b-2 border-slate-800 pb-6">
            <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 mb-1">Relatório de Acompanhamento Acadêmico</h1>
            <h2 className="text-sm font-bold text-slate-500 uppercase tracking-widest">{period === 'stage' ? STAGES.find(s => s.id === activeStage)?.name : 'Geral (Ano Completo)'} - 2026</h2>
          </div>

          {/* Student Info */}
          <div className="grid grid-cols-2 gap-4 mb-8 bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div>
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Aluno(a)</span>
              <span className="block text-lg font-bold text-slate-900">{student.name}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Turma</span>
              <span className="block text-lg font-bold text-slate-900">{activeClass}</span>
            </div>
          </div>

          {/* Body */}
          <div className="mb-10 text-slate-700 text-[15px] leading-relaxed text-justify space-y-4">
            <p>
              Prezados Senhores Pais e/ou Responsáveis,
            </p>
            {generateFormalText().map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          {/* Signature */}
          <div className="mt-16 flex flex-col items-center justify-center pt-8">
            <div className="w-64 border-t border-slate-400 mb-2"></div>
            <p className="font-bold text-slate-800 text-sm">Coordenação Pedagógica / Professor(a)</p>
            <p className="text-xs text-slate-500 mt-1">Data: ___/___/2026</p>
          </div>
        </div>

      </div>
    </div>
  );
}
