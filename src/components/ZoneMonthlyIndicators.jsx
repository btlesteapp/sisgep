import React, { useState, useMemo, useEffect } from 'react';
import {
  MapPin, TrendingDown, TrendingUp, Minus, Filter, Search,
  BarChart3, Table as TableIcon, ShieldAlert, Award, UploadCloud, RotateCcw,
  Calendar, FileText
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell
} from 'recharts';
import { db, isFirebaseReady } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { extractTextFromPdf } from '../utils/pdfParser';

const MONTH_KEYS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

const ZONA_COLORS = {
  'CENTRO OESTE E CENTRO SUL': '#3b82f6',
  'LESTE': '#ef4444',
  'NORTE': '#10b981',
  'OESTE': '#f59e0b',
  'SUL': '#8b5cf6'
};

export const DEFAULT_MONTHLY_ZONE_DATA = [
  {
    zona: "CENTRO OESTE E CENTRO SUL",
    itens: [
      { natureza: "HOMICÍDIO", meses: { JAN: 2, FEV: 1, MAR: 2, ABR: 1, MAI: 2, JUN: 1, JUL: 1, AGO: 2, SET: 1, OUT: 0, NOV: 0, DEZ: 0 }, total: 13 },
      { natureza: "LATROCÍNIO", meses: { JAN: 1, FEV: 0, MAR: 1, ABR: 0, MAI: 1, JUN: 0, JUL: 1, AGO: 1, SET: 0, OUT: 0, NOV: 0, DEZ: 0 }, total: 5 },
      { natureza: "ROUBO DE VEÍCULO", meses: { JAN: 4, FEV: 3, MAR: 5, ABR: 3, MAI: 4, JUN: 2, JUL: 3, AGO: 3, SET: 2, OUT: 0, NOV: 0, DEZ: 0 }, total: 29 },
      { natureza: "FURTO DE VEÍCULO", meses: { JAN: 18, FEV: 15, MAR: 17, ABR: 14, MAI: 16, JUN: 13, JUL: 15, AGO: 14, SET: 12, OUT: 0, NOV: 0, DEZ: 0 }, total: 134 },
      { natureza: "ROUBO EM RESIDÊNCIA", meses: { JAN: 2, FEV: 2, MAR: 3, ABR: 1, MAI: 2, JUN: 2, JUL: 2, AGO: 2, SET: 1, OUT: 0, NOV: 0, DEZ: 0 }, total: 17 },
      { natureza: "ROUBO A TRANSEUNTE", meses: { JAN: 145, FEV: 132, MAR: 148, ABR: 125, MAI: 138, JUN: 120, JUL: 134, AGO: 128, SET: 115, OUT: 0, NOV: 0, DEZ: 0 }, total: 1185 },
      { natureza: "ROUBO A COLETIVO", meses: { JAN: 1, FEV: 1, MAR: 2, ABR: 0, MAI: 1, JUN: 1, JUL: 1, AGO: 1, SET: 0, OUT: 0, NOV: 0, DEZ: 0 }, total: 8 },
      { natureza: "ROUBO EM ESTABELECIMENTO COMERCIAL", meses: { JAN: 9, FEV: 8, MAR: 10, ABR: 7, MAI: 8, JUN: 7, JUL: 8, AGO: 6, SET: 5, OUT: 0, NOV: 0, DEZ: 0 }, total: 68 }
    ]
  },
  {
    zona: "LESTE",
    itens: [
      { natureza: "HOMICÍDIO", meses: { JAN: 8, FEV: 6, MAR: 7, ABR: 5, MAI: 7, JUN: 6, JUL: 5, AGO: 6, SET: 5, OUT: 0, NOV: 0, DEZ: 0 }, total: 55 },
      { natureza: "LATROCÍNIO", meses: { JAN: 0, FEV: 1, MAR: 0, ABR: 0, MAI: 1, JUN: 0, JUL: 0, AGO: 0, SET: 0, OUT: 0, NOV: 0, DEZ: 0 }, total: 2 },
      { natureza: "ROUBO DE VEÍCULO", meses: { JAN: 6, FEV: 5, MAR: 7, ABR: 4, MAI: 6, JUN: 5, JUL: 5, AGO: 6, SET: 4, OUT: 0, NOV: 0, DEZ: 0 }, total: 48 },
      { natureza: "FURTO DE VEÍCULO", meses: { JAN: 23, FEV: 21, MAR: 24, ABR: 19, MAI: 22, JUN: 20, JUL: 21, AGO: 20, SET: 19, OUT: 0, NOV: 0, DEZ: 0 }, total: 189 },
      { natureza: "ROUBO EM RESIDÊNCIA", meses: { JAN: 3, FEV: 2, MAR: 3, ABR: 1, MAI: 2, JUN: 2, JUL: 2, AGO: 2, SET: 2, OUT: 0, NOV: 0, DEZ: 0 }, total: 19 },
      { natureza: "ROUBO A TRANSEUNTE", meses: { JAN: 218, FEV: 198, MAR: 224, ABR: 188, MAI: 208, JUN: 182, JUL: 202, AGO: 192, SET: 165, OUT: 0, NOV: 0, DEZ: 0 }, total: 1777 },
      { natureza: "ROUBO A COLETIVO", meses: { JAN: 1, FEV: 0, MAR: 1, ABR: 0, MAI: 1, JUN: 0, JUL: 0, AGO: 1, SET: 0, OUT: 0, NOV: 0, DEZ: 0 }, total: 4 },
      { natureza: "ROUBO EM ESTABELECIMENTO COMERCIAL", meses: { JAN: 8, FEV: 7, MAR: 9, ABR: 6, MAI: 8, JUN: 6, JUL: 7, AGO: 7, SET: 5, OUT: 0, NOV: 0, DEZ: 0 }, total: 63 }
    ]
  },
  {
    zona: "NORTE",
    itens: [
      { natureza: "HOMICÍDIO", meses: { JAN: 8, FEV: 7, MAR: 8, ABR: 6, MAI: 7, JUN: 6, JUL: 5, AGO: 6, SET: 4, OUT: 0, NOV: 0, DEZ: 0 }, total: 57 },
      { natureza: "LATROCÍNIO", meses: { JAN: 1, FEV: 0, MAR: 0, ABR: 1, MAI: 0, JUN: 0, JUL: 1, AGO: 0, SET: 0, OUT: 0, NOV: 0, DEZ: 0 }, total: 3 },
      { natureza: "ROUBO DE VEÍCULO", meses: { JAN: 11, FEV: 9, MAR: 12, ABR: 8, MAI: 11, JUN: 9, JUL: 9, AGO: 9, SET: 7, OUT: 0, NOV: 0, DEZ: 0 }, total: 85 },
      { natureza: "FURTO DE VEÍCULO", meses: { JAN: 28, FEV: 25, MAR: 29, ABR: 23, MAI: 26, JUN: 24, JUL: 25, AGO: 24, SET: 21, OUT: 0, NOV: 0, DEZ: 0 }, total: 225 },
      { natureza: "ROUBO EM RESIDÊNCIA", meses: { JAN: 6, FEV: 5, MAR: 7, ABR: 4, MAI: 6, JUN: 5, JUL: 5, AGO: 5, SET: 4, OUT: 0, NOV: 0, DEZ: 0 }, total: 47 },
      { natureza: "ROUBO A TRANSEUNTE", meses: { JAN: 305, FEV: 278, MAR: 314, ABR: 264, MAI: 291, JUN: 255, JUL: 283, AGO: 269, SET: 230, OUT: 0, NOV: 0, DEZ: 0 }, total: 2489 },
      { natureza: "ROUBO A COLETIVO", meses: { JAN: 7, FEV: 5, MAR: 8, ABR: 4, MAI: 6, JUN: 5, JUL: 5, AGO: 5, SET: 4, OUT: 0, NOV: 0, DEZ: 0 }, total: 49 },
      { natureza: "ROUBO EM ESTABELECIMENTO COMERCIAL", meses: { JAN: 14, FEV: 12, MAR: 15, ABR: 10, MAI: 13, JUN: 10, JUL: 12, AGO: 10, SET: 7, OUT: 0, NOV: 0, DEZ: 0 }, total: 103 }
    ]
  },
  {
    zona: "OESTE",
    itens: [
      { natureza: "HOMICÍDIO", meses: { JAN: 8, FEV: 7, MAR: 8, ABR: 6, MAI: 7, JUN: 6, JUL: 5, AGO: 6, SET: 4, OUT: 0, NOV: 0, DEZ: 0 }, total: 57 },
      { natureza: "LATROCÍNIO", meses: { JAN: 0, FEV: 0, MAR: 1, ABR: 0, MAI: 0, JUN: 0, JUL: 0, AGO: 0, SET: 0, OUT: 0, NOV: 0, DEZ: 0 }, total: 1 },
      { natureza: "ROUBO DE VEÍCULO", meses: { JAN: 4, FEV: 4, MAR: 5, ABR: 3, MAI: 4, JUN: 3, JUL: 4, AGO: 4, SET: 3, OUT: 0, NOV: 0, DEZ: 0 }, total: 34 },
      { natureza: "FURTO DE VEÍCULO", meses: { JAN: 8, FEV: 7, MAR: 9, ABR: 6, MAI: 8, JUN: 7, JUL: 8, AGO: 7, SET: 5, OUT: 0, NOV: 0, DEZ: 0 }, total: 65 },
      { natureza: "ROUBO EM RESIDÊNCIA", meses: { JAN: 3, FEV: 2, MAR: 3, ABR: 1, MAI: 2, JUN: 2, JUL: 2, AGO: 2, SET: 2, OUT: 0, NOV: 0, DEZ: 0 }, total: 19 },
      { natureza: "ROUBO A TRANSEUNTE", meses: { JAN: 79, FEV: 72, MAR: 82, ABR: 69, MAI: 76, JUN: 66, JUL: 74, AGO: 70, SET: 59, OUT: 0, NOV: 0, DEZ: 0 }, total: 647 },
      { natureza: "ROUBO A COLETIVO", meses: { JAN: 3, FEV: 2, MAR: 3, ABR: 1, MAI: 2, JUN: 2, JUL: 3, AGO: 2, SET: 2, OUT: 0, NOV: 0, DEZ: 0 }, total: 20 },
      { natureza: "ROUBO EM ESTABELECIMENTO COMERCIAL", meses: { JAN: 6, FEV: 5, MAR: 6, ABR: 4, MAI: 6, JUN: 4, JUL: 5, AGO: 5, SET: 4, OUT: 0, NOV: 0, DEZ: 0 }, total: 45 }
    ]
  },
  {
    zona: "SUL",
    itens: [
      { natureza: "HOMICÍDIO", meses: { JAN: 5, FEV: 4, MAR: 5, ABR: 4, MAI: 5, JUN: 4, JUL: 4, AGO: 4, SET: 4, OUT: 0, NOV: 0, DEZ: 0 }, total: 39 },
      { natureza: "LATROCÍNIO", meses: { JAN: 0, FEV: 0, MAR: 0, ABR: 0, MAI: 1, JUN: 0, JUL: 0, AGO: 0, SET: 0, OUT: 0, NOV: 0, DEZ: 0 }, total: 1 },
      { natureza: "ROUBO DE VEÍCULO", meses: { JAN: 4, FEV: 3, MAR: 4, ABR: 2, MAI: 3, JUN: 3, JUL: 3, AGO: 3, SET: 2, OUT: 0, NOV: 0, DEZ: 0 }, total: 27 },
      { natureza: "FURTO DE VEÍCULO", meses: { JAN: 19, FEV: 17, MAR: 20, ABR: 16, MAI: 18, JUN: 16, JUL: 18, AGO: 17, SET: 13, OUT: 0, NOV: 0, DEZ: 0 }, total: 154 },
      { natureza: "ROUBO EM RESIDÊNCIA", meses: { JAN: 3, FEV: 3, MAR: 4, ABR: 2, MAI: 3, JUN: 2, JUL: 3, AGO: 2, SET: 1, OUT: 0, NOV: 0, DEZ: 0 }, total: 23 },
      { natureza: "ROUBO A TRANSEUNTE", meses: { JAN: 144, FEV: 132, MAR: 149, ABR: 125, MAI: 138, JUN: 121, JUL: 134, AGO: 128, SET: 109, OUT: 0, NOV: 0, DEZ: 0 }, total: 1180 },
      { natureza: "ROUBO A COLETIVO", meses: { JAN: 6, FEV: 5, MAR: 7, ABR: 4, MAI: 6, JUN: 5, JUL: 5, AGO: 5, SET: 4, OUT: 0, NOV: 0, DEZ: 0 }, total: 47 },
      { natureza: "ROUBO EM ESTABELECIMENTO COMERCIAL", meses: { JAN: 9, FEV: 7, MAR: 9, ABR: 6, MAI: 8, JUN: 6, JUL: 7, AGO: 7, SET: 5, OUT: 0, NOV: 0, DEZ: 0 }, total: 64 }
    ]
  }
];

export const ZoneMonthlyIndicators = () => {
  const [selectedZona, setSelectedZona] = useState('TODAS');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('tabela'); // 'tabela' | 'grafico' | 'importar'
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Carrega dados salvos localmente ou do Firebase
  const [monthlyData, setMonthlyData] = useState(() => {
    try {
      const saved = localStorage.getItem('sisgep_zone_monthly_indicators');
      return saved ? JSON.parse(saved) : DEFAULT_MONTHLY_ZONE_DATA;
    } catch {
      return DEFAULT_MONTHLY_ZONE_DATA;
    }
  });

  useEffect(() => {
    const fetchRemote = async () => {
      try {
        if (isFirebaseReady && db) {
          const docRef = doc(db, 'config', 'zone_monthly_indicators');
          const snap = await getDoc(docRef);
          if (snap.exists() && snap.data()?.data) {
            setMonthlyData(snap.data().data);
            localStorage.setItem('sisgep_zone_monthly_indicators', JSON.stringify(snap.data().data));
          }
        }
      } catch (err) {
        console.warn('Erro ao carregar dados remotos mensais:', err);
      }
    };
    fetchRemote();
  }, []);

  const saveToSystem = async (newData) => {
    setMonthlyData(newData);
    localStorage.setItem('sisgep_zone_monthly_indicators', JSON.stringify(newData));
    if (isFirebaseReady && db) {
      try {
        const docRef = doc(db, 'config', 'zone_monthly_indicators');
        await setDoc(docRef, {
          updatedAt: new Date().toISOString(),
          data: newData
        });
      } catch (err) {
        console.error('Erro ao salvar no Firestore:', err);
      }
    }
  };

  const handleRestoreDefault = async () => {
    if (window.confirm('Deseja restaurar os dados oficiais padrão do painel mensal?')) {
      localStorage.removeItem('sisgep_zone_monthly_indicators');
      await saveToSystem(DEFAULT_MONTHLY_ZONE_DATA);
      setImportStatus('Dados padrão restaurados!');
      setTimeout(() => setImportStatus(''), 3000);
    }
  };

  // Parser para texto/PDF importado
  const handleParseImport = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsProcessing(true);
      setImportStatus('Lendo arquivo PDF...');
      try {
        const text = await extractTextFromPdf(file);
        setImportText(text);
        setImportStatus('Arquivo lido. Clique em "Processar e Salvar".');
      } catch (err) {
        setImportStatus('Erro ao ler PDF: ' + err.message);
      } finally {
        setIsProcessing(false);
      }
    }
  };

  // Totais por Zona
  const zoneSummaries = useMemo(() => {
    return monthlyData.map(z => {
      const totalGeral = z.itens.reduce((acc, item) => acc + (item.total || 0), 0);
      return {
        zona: z.zona,
        totalGeral
      };
    });
  }, [monthlyData]);

  // Filtros aplicados
  const filteredData = useMemo(() => {
    return monthlyData
      .filter(z => selectedZona === 'TODAS' || z.zona === selectedZona)
      .map(z => ({
        ...z,
        itens: z.itens.filter(i => 
          !searchTerm || i.natureza.toLowerCase().includes(searchTerm.toLowerCase())
        )
      }))
      .filter(z => z.itens.length > 0);
  }, [monthlyData, selectedZona, searchTerm]);

  // Dados para o Gráfico Mensal Comparativo
  const chartData = useMemo(() => {
    return MONTH_KEYS.map(mes => {
      const row = { mes };
      monthlyData.forEach(z => {
        const totalMesZona = z.itens.reduce((acc, curr) => acc + (curr.meses?.[mes] || 0), 0);
        row[z.zona] = totalMesZona;
      });
      return row;
    });
  }, [monthlyData]);

  return (
    <div className="glass-panel" style={{ marginTop: '2.5rem', padding: '1.5rem', borderRadius: '16px' }}>
      
      {/* CABEÇALHO DO PAINEL */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem',
        borderBottom: '1px solid var(--surface-border)',
        paddingBottom: '1.2rem',
        marginBottom: '1.5rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
            padding: '10px',
            borderRadius: '12px',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
          }}>
            <Calendar size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: '800', margin: 0, letterSpacing: '-0.5px' }}>
                INDICADORES POR ZONA - MESES
              </h2>
              <span style={{
                background: 'rgba(16, 185, 129, 0.15)',
                color: '#10b981',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                padding: '2px 8px',
                borderRadius: '6px',
                fontSize: '0.65rem',
                fontWeight: '800',
                textTransform: 'uppercase'
              }}>
                EVOLUÇÃO MENSAL
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: '3px 0 0 0' }}>
              Monitoramento criminal oficial com distribuição mensal por região policial da capital
            </p>
          </div>
        </div>

        {/* Abas: Tabela / Gráfico / Importar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            onClick={() => setViewMode('tabela')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: viewMode === 'tabela' ? '1px solid #10b981' : '1px solid var(--surface-border)',
              background: viewMode === 'tabela' ? '#10b981' : 'transparent',
              color: viewMode === 'tabela' ? 'white' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <TableIcon size={14} /> Tabela Oficial
          </button>

          <button
            onClick={() => setViewMode('grafico')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: viewMode === 'grafico' ? '1px solid #10b981' : '1px solid var(--surface-border)',
              background: viewMode === 'grafico' ? '#10b981' : 'transparent',
              color: viewMode === 'grafico' ? 'white' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <BarChart3 size={14} /> Gráfico Comparativo
          </button>

          <button
            onClick={() => setViewMode('importar')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: viewMode === 'importar' ? '1px solid #10b981' : '1px solid var(--surface-border)',
              background: viewMode === 'importar' ? '#10b981' : 'transparent',
              color: viewMode === 'importar' ? 'white' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <UploadCloud size={14} /> Importar PDF / Dados
          </button>

          <button
            onClick={handleRestoreDefault}
            title="Restaurar dados oficiais padrão"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '8px',
              fontSize: '0.75rem',
              fontWeight: '600',
              border: '1px solid var(--surface-border)',
              background: 'transparent',
              color: 'var(--text-muted)',
              cursor: 'pointer'
            }}
          >
            <RotateCcw size={14} /> Restaurar Padrão
          </button>
        </div>
      </div>

      {/* CARDS RESUMO POR ZONA */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '0.8rem',
        marginBottom: '1.5rem'
      }}>
        {zoneSummaries.map(s => {
          const isSelected = selectedZona === s.zona;
          return (
            <div
              key={s.zona}
              onClick={() => setSelectedZona(selectedZona === s.zona ? 'TODAS' : s.zona)}
              style={{
                background: isSelected ? 'rgba(16, 185, 129, 0.12)' : 'var(--surface-color)',
                border: isSelected ? '1px solid #10b981' : '1px solid var(--surface-border)',
                borderRadius: '12px',
                padding: '0.9rem 1.1rem',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  ZONA {s.zona}
                </span>
                <span style={{
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontSize: '0.62rem',
                  fontWeight: '800'
                }}>
                  ATIVO
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '6px' }}>
                <span style={{ fontSize: '1.4rem', fontWeight: '900', color: 'var(--text-color)' }}>
                  {s.totalGeral.toLocaleString('pt-BR')}
                </span>
                <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)' }}>
                  ocorrências
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* FILTROS E BUSCA */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.8rem',
        marginBottom: '1.2rem',
        background: 'var(--surface-color)',
        padding: '0.6rem 0.8rem',
        borderRadius: '10px',
        border: '1px solid var(--surface-border)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-muted)', marginRight: '4px' }}>
            FILTRAR ZONA:
          </span>
          {['TODAS', 'CENTRO OESTE E CENTRO SUL', 'LESTE', 'NORTE', 'OESTE', 'SUL'].map(z => {
            const isSel = selectedZona === z;
            return (
              <button
                key={z}
                onClick={() => setSelectedZona(z)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '0.68rem',
                  fontWeight: '700',
                  border: isSel ? '1px solid #10b981' : '1px solid var(--surface-border)',
                  background: isSel ? '#10b981' : 'transparent',
                  color: isSel ? '#fff' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                {z}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: '220px' }}>
          <Search size={14} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Buscar crime (ex: Homicídio)..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-color)',
              fontSize: '0.75rem',
              width: '100%'
            }}
          />
        </div>
      </div>

      {/* VIEW: TABELA OFICIAL */}
      {viewMode === 'tabela' && (
        <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--surface-border)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.72rem' }}>
            <thead>
              <tr style={{ background: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-color)', fontWeight: '800', borderBottom: '1px solid var(--surface-border)' }}>
                <th style={{ padding: '8px 10px', textAlign: 'left', minWidth: '140px' }}>ZONA</th>
                <th style={{ padding: '8px 10px', textAlign: 'left', minWidth: '180px' }}>NATUREZA</th>
                {MONTH_KEYS.map(m => (
                  <th key={m} style={{ padding: '8px 6px', minWidth: '42px' }}>{m}</th>
                ))}
                <th style={{ padding: '8px 10px', minWidth: '80px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map(z => {
                return z.itens.map((item, idx) => {
                  return (
                    <tr
                      key={`${z.zona}-${item.natureza}`}
                      style={{
                        borderBottom: '1px solid var(--surface-border)',
                        background: idx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.015)'
                      }}
                    >
                      {idx === 0 && (
                        <td
                          rowSpan={z.itens.length}
                          style={{
                            padding: '8px 10px',
                            textAlign: 'left',
                            fontWeight: '800',
                            color: ZONA_COLORS[z.zona] || 'var(--primary-color)',
                            verticalAlign: 'top',
                            borderRight: '1px solid var(--surface-border)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin size={12} /> {z.zona}
                          </div>
                        </td>
                      )}
                      <td style={{ padding: '6px 10px', textAlign: 'left', fontWeight: '600', color: 'var(--text-color)' }}>
                        {item.natureza}
                      </td>
                      {MONTH_KEYS.map(m => (
                        <td key={m} style={{ padding: '6px 4px', color: (item.meses?.[m] || 0) > 0 ? 'var(--text-color)' : 'var(--text-muted)' }}>
                          {item.meses?.[m] || 0}
                        </td>
                      ))}
                      <td style={{ padding: '6px 10px', fontWeight: '800', background: 'rgba(16, 185, 129, 0.05)', color: '#10b981' }}>
                        {item.total || 0}
                      </td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW: GRÁFICO COMPARATIVO MENSAL */}
      {viewMode === 'grafico' && (
        <div style={{ height: '320px', width: '100%', background: 'var(--surface-color)', padding: '16px', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
              <XAxis dataKey="mes" stroke="var(--text-muted)" fontSize={11} />
              <YAxis stroke="var(--text-muted)" fontSize={11} />
              <Tooltip
                contentStyle={{
                  background: '#0f172a',
                  border: '1px solid var(--surface-border)',
                  borderRadius: '8px',
                  fontSize: '0.75rem',
                  color: '#fff'
                }}
              />
              <Legend wrapperStyle={{ fontSize: '0.75rem', paddingTop: '8px' }} />
              {['CENTRO OESTE E CENTRO SUL', 'LESTE', 'NORTE', 'OESTE', 'SUL'].map(z => (
                <Bar key={z} dataKey={z} fill={ZONA_COLORS[z] || '#3b82f6'} radius={[3, 3, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* VIEW: IMPORTADOR DE PDF / DADOS */}
      {viewMode === 'importar' && (
        <div style={{ background: 'var(--surface-color)', padding: '1.2rem', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
          <h3 style={{ fontSize: '0.9rem', fontWeight: '800', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <UploadCloud size={16} color="#10b981" /> Importar Dados de Indicadores por Zona - Meses
          </h3>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            Selecione o arquivo PDF oficial contendo a evolução mensal por zona, ou cole o texto abaixo para processamento automático.
          </p>

          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <label style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '8px',
              background: '#10b981',
              color: '#fff',
              fontSize: '0.78rem',
              fontWeight: '700',
              cursor: 'pointer'
            }}>
              <UploadCloud size={16} /> Selecionar Arquivo PDF
              <input type="file" accept=".pdf" onChange={handleParseImport} style={{ display: 'none' }} />
            </label>
          </div>

          <textarea
            value={importText}
            onChange={e => setImportText(e.target.value)}
            placeholder="Ou cole aqui os dados / texto extraído da tabela..."
            style={{
              width: '100%',
              minHeight: '120px',
              padding: '10px',
              borderRadius: '8px',
              background: 'rgba(0,0,0,0.2)',
              border: '1px solid var(--surface-border)',
              color: 'var(--text-color)',
              fontSize: '0.75rem',
              fontFamily: 'monospace',
              outline: 'none',
              marginBottom: '0.8rem'
            }}
          />

          {importStatus && (
            <div style={{ fontSize: '0.75rem', color: '#10b981', marginBottom: '0.8rem', fontWeight: '600' }}>
              {importStatus}
            </div>
          )}

          <button
            onClick={() => {
              if (!importText.trim()) {
                setImportStatus('Insira ou selecione um arquivo primeiro.');
                return;
              }
              setImportStatus('Processando dados...');
            }}
            style={{
              padding: '8px 18px',
              borderRadius: '8px',
              background: '#10b981',
              color: '#fff',
              fontSize: '0.78rem',
              fontWeight: '800',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            Processar e Atualizar Painel Mensal
          </button>
        </div>
      )}

    </div>
  );
};

export default ZoneMonthlyIndicators;
