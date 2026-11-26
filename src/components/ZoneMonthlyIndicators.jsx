import React, { useState, useMemo, useEffect } from 'react';
import {
  MapPin, TrendingDown, TrendingUp, Minus, Filter, Search,
  BarChart3, Table as TableIcon, ShieldAlert, Award, UploadCloud, RotateCcw,
  Calendar, FileText, ChevronDown, Check, SlidersHorizontal
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell, LineChart, Line
} from 'recharts';
import { db, isFirebaseReady } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { extractTextFromPdf } from '../utils/pdfParser';
import INITIAL_DATA from '../data/zoneMonthlyIndicatorsData.json';

const ALL_MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const ALL_YEARS = [2021, 2022, 2023, 2024, 2025, 2026];

const ZONA_COLORS = {
  'CENTRO OESTE E CENTRO SUL': '#3b82f6',
  'LESTE': '#ef4444',
  'NORTE': '#10b981',
  'OESTE': '#f59e0b',
  'SUL': '#8b5cf6'
};

const ZONA_NAMES = [
  'CENTRO OESTE E CENTRO SUL',
  'LESTE',
  'NORTE',
  'OESTE',
  'SUL'
];

const formatYearRange = (years) => {
  if (!years || years.length === 0) return '';
  if (years.length === 1) return `Ano ${years[0]}`;
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);
  if (minYear === maxYear) return `${minYear}`;
  return years.length >= 3 ? `${minYear} a ${maxYear}` : `${minYear} vs ${maxYear}`;
};

const getBadge = (valBase, valTarget, isInverse = true) => {
  const numBase = Number(valBase || 0);
  const numTarget = Number(valTarget || 0);
  const diff = numTarget - numBase;

  if (diff === 0) {
    return {
      text: '— NEUTRO',
      tipo: 'neutro',
      style: {
        background: 'rgba(148, 163, 184, 0.12)',
        color: 'var(--text-muted)',
        border: '1px solid rgba(148, 163, 184, 0.25)'
      }
    };
  }

  const pct = numBase > 0 ? ((diff) / numBase) * 100 : (numTarget > 0 ? 100 : 0);
  const isGood = isInverse ? diff < 0 : diff > 0;
  const useAbsolute = (numBase < 15 && numTarget < 15);
  const formattedDiff = diff > 0 ? `+${diff % 1 === 0 ? diff : diff.toFixed(1)}` : `${diff % 1 === 0 ? diff : diff.toFixed(1)}`;
  const formattedPct = `${pct > 0 ? `+${pct.toFixed(0)}%` : `${pct.toFixed(0)}%`}`;

  const text = useAbsolute
    ? `${formattedDiff} REGISTROS`
    : `${formattedPct}${Math.abs(pct) >= 20 ? ' 👍' : ''}`;

  if (isGood) {
    return {
      text,
      tipo: 'bom',
      style: {
        background: 'rgba(16, 185, 129, 0.15)',
        color: '#10b981',
        border: '1px solid rgba(16, 185, 129, 0.3)'
      }
    };
  } else {
    return {
      text,
      tipo: 'ruim',
      style: {
        background: 'rgba(239, 68, 68, 0.15)',
        color: '#ef4444',
        border: '1px solid rgba(239, 68, 68, 0.3)'
      }
    };
  }
};

export const ZoneMonthlyIndicators = () => {
  const [selectedZona, setSelectedZona] = useState('TODAS');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('tabela'); // 'tabela' | 'grafico' | 'importar'
  const [chartCrime, setChartCrime] = useState('TODOS');
  const [chartType, setChartType] = useState('bar'); // 'bar' | 'line'

  // FILTROS PRINCIPAIS: ANOS E MESES
  // Padrão: 2025 vs 2026 para comparativo oficial e Jan a Out (meses 0 a 9)
  const [selectedYears, setSelectedYears] = useState([2025, 2026]);
  const [selectedMonths, setSelectedMonths] = useState([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

  // Modo de exibição das colunas na tabela quando múltiplos anos selecionados
  // 'anos_expandidos': mostra sub-colunas de cada ano por mês (ex: Jan 25 | Jan 26)
  // 'ano_alvo': mostra apenas o ano mais recente para cada mês
  const [subColumnMode, setSubColumnMode] = useState('anos_expandidos');

  // Importador
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Carrega dados salvos localmente ou do Firebase com fallback em INITIAL_DATA
  const [monthlyData, setMonthlyData] = useState(() => {
    try {
      const saved = localStorage.getItem('sisgep_zone_monthly_indicators_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].itens) {
          return parsed;
        }
      }
      return INITIAL_DATA;
    } catch {
      return INITIAL_DATA;
    }
  });

  useEffect(() => {
    const fetchRemote = async () => {
      try {
        if (isFirebaseReady && db) {
          const docRef = doc(db, 'config', 'zone_monthly_indicators_v2');
          const snap = await getDoc(docRef);
          if (snap.exists() && snap.data()?.data) {
            const data = snap.data().data;
            setMonthlyData(data);
            localStorage.setItem('sisgep_zone_monthly_indicators_v2', JSON.stringify(data));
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
    localStorage.setItem('sisgep_zone_monthly_indicators_v2', JSON.stringify(newData));
    if (isFirebaseReady && db) {
      try {
        const docRef = doc(db, 'config', 'zone_monthly_indicators_v2');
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
    if (window.confirm('Deseja restaurar os dados oficiais padrão do arquivo CGD Indicadores - Jan a Out (2021 a 2026)?')) {
      localStorage.removeItem('sisgep_zone_monthly_indicators_v2');
      await saveToSystem(INITIAL_DATA);
      setImportStatus('Dados padrão restaurados com sucesso!');
      setTimeout(() => setImportStatus(''), 3000);
    }
  };

  // Parser para novo PDF
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setImportStatus('Lendo arquivo PDF...');
    try {
      const text = await extractTextFromPdf(file);
      setImportText(text);
      setImportStatus('Arquivo lido. Pronto para processar.');
    } catch (err) {
      setImportStatus('Erro ao ler PDF: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Cálculos do período selecionado
  const baseYear = selectedYears.length > 1
    ? Math.min(...selectedYears)
    : (selectedYears[0] > 2021 ? selectedYears[0] - 1 : selectedYears[0] || 2025);

  const targetYear = selectedYears.length > 0
    ? Math.max(...selectedYears)
    : 2026;

  const yearRangeLabel = formatYearRange(selectedYears);

  // Calcula soma de meses selecionados para um determinado item e ano
  const getItemMonthsTotal = (item, year, monthsList) => {
    return monthsList.reduce((acc, mIdx) => {
      const mName = ALL_MONTHS[mIdx];
      const val = item.meses?.[mName]?.[year] ?? 0;
      return acc + Number(val || 0);
    }, 0);
  };

  // Totais por Zona dinâmicos com base nos meses e anos selecionados
  const zoneSummaries = useMemo(() => {
    return monthlyData.map(z => {
      const totBase = z.itens.reduce((acc, curr) => acc + getItemMonthsTotal(curr, baseYear, selectedMonths), 0);
      const totTarget = z.itens.reduce((acc, curr) => acc + getItemMonthsTotal(curr, targetYear, selectedMonths), 0);
      const diff = totTarget - totBase;
      const pct = totBase > 0 ? ((diff / totBase) * 100).toFixed(1) : 0;
      const isReduction = diff <= 0;

      return {
        zona: z.zona,
        totBase,
        totTarget,
        diff,
        pct: `${pct > 0 ? `+${pct}` : pct}%`,
        isReduction
      };
    });
  }, [monthlyData, baseYear, targetYear, selectedMonths]);

  // Lista de naturezas disponíveis
  const availableCrimes = useMemo(() => {
    if (!monthlyData || monthlyData.length === 0) return [];
    return monthlyData[0].itens.map(i => i.natureza);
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

  // Label do período de meses
  const getMonthsPeriodLabel = () => {
    if (selectedMonths.length === 12) return 'Ano Inteiro (Jan a Dez)';
    if (selectedMonths.length === 10 && selectedMonths.every((m, idx) => m === idx)) return 'Jan a Out (10 Meses)';
    if (selectedMonths.length === 9 && selectedMonths.every((m, idx) => m === idx)) return 'Jan a Set (9 Meses)';
    if (selectedMonths.length === 6 && selectedMonths.every((m, idx) => m === idx)) return '1º Semestre (Jan a Jun)';
    if (selectedMonths.length === 6 && selectedMonths.every((m, idx) => m === idx + 6)) return '2º Semestre (Jul a Dez)';
    if (selectedMonths.length === 1) return ALL_MONTHS[selectedMonths[0]];
    return `${selectedMonths.length} meses (${selectedMonths.map(i => ALL_MONTHS[i]).join(', ')})`;
  };

  const toggleMonth = (idx) => {
    if (selectedMonths.includes(idx)) {
      if (selectedMonths.length === 1) return; // manter ao menos 1 mês
      setSelectedMonths(selectedMonths.filter(m => m !== idx));
    } else {
      setSelectedMonths([...selectedMonths, idx].sort((a, b) => a - b));
    }
  };

  const toggleYear = (yr) => {
    if (selectedYears.includes(yr)) {
      if (selectedYears.length === 1) return; // manter ao menos 1 ano
      setSelectedYears(selectedYears.filter(y => y !== yr));
    } else {
      setSelectedYears([...selectedYears, yr].sort((a, b) => a - b));
    }
  };

  // Dados para Gráfico Comparativo Mensal
  const chartData = useMemo(() => {
    return selectedMonths.map(mIdx => {
      const mes = ALL_MONTHS[mIdx];
      const row = { mes };

      monthlyData.forEach(z => {
        if (selectedZona !== 'TODAS' && z.zona !== selectedZona) return;

        let valBase = 0;
        let valTarget = 0;

        z.itens.forEach(item => {
          if (chartCrime !== 'TODOS' && item.natureza !== chartCrime) return;
          valBase += (item.meses?.[mes]?.[baseYear] || 0);
          valTarget += (item.meses?.[mes]?.[targetYear] || 0);
        });

        if (selectedZona === 'TODAS') {
          row[`${z.zona} (${targetYear})`] = valTarget;
        } else {
          row[`Ano ${baseYear}`] = (row[`Ano ${baseYear}`] || 0) + valBase;
          row[`Ano ${targetYear}`] = (row[`Ano ${targetYear}`] || 0) + valTarget;
        }
      });

      return row;
    });
  }, [monthlyData, selectedZona, chartCrime, baseYear, targetYear, selectedMonths]);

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
        marginBottom: '1.2rem'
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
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
                {getMonthsPeriodLabel()} • {yearRangeLabel}
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: '3px 0 0 0' }}>
              CGD Indicadores oficiais com distribuição mês a mês e série histórica comparativa por região policial
            </p>
          </div>
        </div>

        {/* Abas Superiores: Tabela / Gráfico / Importar / Restaurar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            onClick={() => setViewMode('tabela')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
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
              padding: '7px 14px',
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
              padding: '7px 14px',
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
            title="Restaurar dados originais da planilha CGD Indicadores"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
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

      {/* CARDS DE RESUMO POR ZONA (DINÂMICOS CONFORME MESES E ANOS) */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
        gap: '0.8rem',
        marginBottom: '1.2rem'
      }}>
        {zoneSummaries.map(s => {
          const isSelected = selectedZona === s.zona;
          return (
            <div
              key={s.zona}
              onClick={() => setSelectedZona(selectedZona === s.zona ? 'TODAS' : s.zona)}
              style={{
                background: isSelected ? 'rgba(16, 185, 129, 0.12)' : 'var(--surface-color)',
                border: isSelected ? '1.5px solid #10b981' : '1px solid var(--surface-border)',
                borderRadius: '12px',
                padding: '0.85rem 1.1rem',
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: isSelected ? '0 4px 15px rgba(16, 185, 129, 0.2)' : 'none'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  ZONA {s.zona}
                </span>
                <span style={{
                  background: s.isReduction ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  color: s.isReduction ? '#10b981' : '#ef4444',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontSize: '0.62rem',
                  fontWeight: '800'
                }}>
                  {s.pct}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '6px' }}>
                <span style={{ fontSize: '1.40rem', fontWeight: '900', color: 'var(--text-color)' }}>
                  {s.totTarget.toLocaleString('pt-BR')}
                  <span style={{ fontSize: '0.68rem', fontWeight: '500', color: 'var(--text-muted)', marginLeft: '4px' }}>em {targetYear}</span>
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {s.totBase.toLocaleString('pt-BR')} <span style={{ fontSize: '0.60rem' }}>({baseYear})</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* 1. FILTRO DE ANOS (ESTILO IDÊNTICO AOS OUTROS PAINÉIS DO DASHBOARD) */}
      {/* ========================================================================= */}
      <div style={{
        background: 'rgba(255, 255, 255, 0.02)',
        border: '1px solid var(--surface-border)',
        borderRadius: '12px',
        padding: '10px 14px',
        marginBottom: '0.8rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px'
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Calendar size={14} color="#10b981" />
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-color)', textTransform: 'uppercase' }}>
              FILTRO DE ANOS (INDICADORES POR ZONA - MESES):
            </span>
            <span style={{
              fontSize: '0.68rem',
              fontWeight: '700',
              color: '#10b981',
              background: 'rgba(16, 185, 129, 0.12)',
              padding: '2px 8px',
              borderRadius: '6px'
            }}>
              {yearRangeLabel}
            </span>
          </div>

          {/* Atalhos Rápidos de Anos */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSelectedYears([...ALL_YEARS])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedYears.length === 6 ? '#10b981' : 'transparent',
                color: selectedYears.length === 6 ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              Todos (2021 a 2026)
            </button>
            <button
              type="button"
              onClick={() => setSelectedYears([2025, 2026])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedYears.length === 2 && selectedYears.includes(2025) && selectedYears.includes(2026) ? '#10b981' : 'transparent',
                color: selectedYears.length === 2 && selectedYears.includes(2025) && selectedYears.includes(2026) ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              2025 vs 2026
            </button>
            <button
              type="button"
              onClick={() => setSelectedYears([2024, 2025, 2026])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedYears.length === 3 && selectedYears.includes(2024) ? '#10b981' : 'transparent',
                color: selectedYears.length === 3 && selectedYears.includes(2024) ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              2024 a 2026
            </button>
            <button
              type="button"
              onClick={() => setSelectedYears([2021, 2026])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedYears.length === 2 && selectedYears.includes(2021) && selectedYears.includes(2026) ? '#10b981' : 'transparent',
                color: selectedYears.length === 2 && selectedYears.includes(2021) && selectedYears.includes(2026) ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              2021 vs 2026
            </button>
          </div>
        </div>

        {/* Pílulas de Cada Ano */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
          {ALL_YEARS.map(yr => {
            const isSelected = selectedYears.includes(yr);
            return (
              <button
                key={yr}
                type="button"
                onClick={() => toggleYear(yr)}
                style={{
                  flex: '1 0 calc(16.66% - 4px)',
                  minWidth: '55px',
                  padding: '6px 4px',
                  borderRadius: '6px',
                  fontSize: '0.70rem',
                  fontWeight: isSelected ? '800' : '600',
                  border: isSelected ? '1px solid #10b981' : '1px solid var(--surface-border)',
                  background: isSelected ? '#10b981' : 'rgba(255, 255, 255, 0.02)',
                  color: isSelected ? '#ffffff' : 'var(--text-muted)',
                  cursor: 'pointer',
                  textAlign: 'center',
                  transition: 'all 0.15s ease'
                }}
              >
                {isSelected ? `✓ ${yr}` : yr}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. FILTRO DE MESES (ESTILO IDÊNTICO AOS OUTROS PAINÉIS DO DASHBOARD) */}
      {/* ========================================================================= */}
      <div style={{
        background: 'rgba(255, 255, 255, 0.02)',
        border: '1px solid var(--surface-border)',
        borderRadius: '12px',
        padding: '10px 14px',
        marginBottom: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px'
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Calendar size={14} color="#10b981" />
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-color)', textTransform: 'uppercase' }}>
              FILTRO DE MESES (INDICADORES POR ZONA - MESES):
            </span>
            <span style={{
              fontSize: '0.68rem',
              fontWeight: '700',
              color: '#10b981',
              background: 'rgba(16, 185, 129, 0.12)',
              padding: '2px 8px',
              borderRadius: '6px'
            }}>
              {getMonthsPeriodLabel()}
            </span>
          </div>

          {/* Atalhos Rápidos de Meses */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSelectedMonths([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedMonths.length === 12 ? '#10b981' : 'transparent',
                color: selectedMonths.length === 12 ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              Todos (Jan a Dez)
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonths([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedMonths.length === 10 && selectedMonths.every((m, idx) => m === idx) ? '#10b981' : 'transparent',
                color: selectedMonths.length === 10 && selectedMonths.every((m, idx) => m === idx) ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              Jan a Out
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonths([0, 1, 2, 3, 4, 5, 6, 7, 8])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedMonths.length === 9 && selectedMonths.every((m, idx) => m === idx) ? '#10b981' : 'transparent',
                color: selectedMonths.length === 9 && selectedMonths.every((m, idx) => m === idx) ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              Jan a Set
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonths([0, 1, 2, 3, 4, 5])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedMonths.length === 6 && selectedMonths.every((m, idx) => m === idx) ? '#10b981' : 'transparent',
                color: selectedMonths.length === 6 && selectedMonths.every((m, idx) => m === idx) ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              1º Sem
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonths([6, 7, 8, 9, 10, 11])}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.65rem',
                fontWeight: '700',
                border: '1px solid var(--surface-border)',
                background: selectedMonths.length === 6 && selectedMonths.every((m, idx) => m === idx + 6) ? '#10b981' : 'transparent',
                color: selectedMonths.length === 6 && selectedMonths.every((m, idx) => m === idx + 6) ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              2º Sem
            </button>
          </div>
        </div>

        {/* Pílulas de Cada Mês */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
          {ALL_MONTHS.map((m, idx) => {
            const isSelected = selectedMonths.includes(idx);
            return (
              <button
                key={m}
                type="button"
                onClick={() => toggleMonth(idx)}
                style={{
                  flex: '1 0 calc(8.33% - 4px)',
                  minWidth: '40px',
                  padding: '6px 4px',
                  borderRadius: '6px',
                  fontSize: '0.70rem',
                  fontWeight: isSelected ? '800' : '600',
                  border: isSelected ? '1px solid #10b981' : '1px solid var(--surface-border)',
                  background: isSelected ? '#10b981' : 'rgba(255, 255, 255, 0.02)',
                  color: isSelected ? '#ffffff' : 'var(--text-muted)',
                  cursor: 'pointer',
                  textAlign: 'center',
                  transition: 'all 0.15s ease'
                }}
              >
                {isSelected ? `✓ ${m}` : m}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. BARRA DE FILTRO POR ZONA, BUSCA E MODO DE COLUNAS */}
      {/* ========================================================================= */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.8rem',
        marginBottom: '1rem',
        background: 'var(--surface-color)',
        padding: '0.6rem 0.8rem',
        borderRadius: '10px',
        border: '1px solid var(--surface-border)'
      }}>
        {/* Filtro por Zona */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.70rem', fontWeight: '700', color: 'var(--text-muted)', marginRight: '4px' }}>
            FILTRAR ZONA:
          </span>
          {['TODAS', ...ZONA_NAMES].map(z => {
            const isSel = selectedZona === z;
            return (
              <button
                key={z}
                onClick={() => setSelectedZona(z)}
                style={{
                  padding: '4px 9px',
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

        {/* Alternância de Modo das Subcolunas (quando múltiplos anos selecionados) */}
        {viewMode === 'tabela' && selectedYears.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', marginRight: '3px' }}>
              EXIBIÇÃO DOS MESES:
            </span>
            <button
              onClick={() => setSubColumnMode('anos_expandidos')}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.66rem',
                fontWeight: '700',
                border: subColumnMode === 'anos_expandidos' ? '1px solid #10b981' : '1px solid var(--surface-border)',
                background: subColumnMode === 'anos_expandidos' ? '#10b981' : 'transparent',
                color: subColumnMode === 'anos_expandidos' ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
              title="Exibe os anos selecionados lado a lado sob cada mês"
            >
              Anos Sob Cada Mês
            </button>
            <button
              onClick={() => setSubColumnMode('ano_alvo')}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.66rem',
                fontWeight: '700',
                border: subColumnMode === 'ano_alvo' ? '1px solid #10b981' : '1px solid var(--surface-border)',
                background: subColumnMode === 'ano_alvo' ? '#10b981' : 'transparent',
                color: subColumnMode === 'ano_alvo' ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
              title="Exibe apenas o ano comparado mais recente (ex: 2026) sob cada mês"
            >
              Foco no Ano Alvo ({targetYear})
            </button>
          </div>
        )}

        {/* Campo de Busca */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: '200px' }}>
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

      {/* ========================================================================= */}
      {/* 4. VIEW: TABELA OFICIAL MENSAL DINÂMICA */}
      {/* ========================================================================= */}
      {viewMode === 'tabela' && (
        <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--surface-border)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.70rem' }}>
            <thead>
              {/* Linha 1 do Cabeçalho */}
              <tr style={{ background: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-color)', fontWeight: '800', borderBottom: '1px solid var(--surface-border)' }}>
                <th rowSpan={selectedYears.length > 1 && subColumnMode === 'anos_expandidos' ? 2 : 1} style={{ padding: '8px 10px', textAlign: 'left', minWidth: '150px' }}>ZONA</th>
                <th rowSpan={selectedYears.length > 1 && subColumnMode === 'anos_expandidos' ? 2 : 1} style={{ padding: '8px 10px', textAlign: 'left', minWidth: '190px' }}>NATUREZA</th>

                {/* Colunas dos Meses Selecionados */}
                {selectedMonths.map(mIdx => {
                  const mName = ALL_MONTHS[mIdx];
                  if (selectedYears.length > 1 && subColumnMode === 'anos_expandidos') {
                    return (
                      <th
                        key={mName}
                        colSpan={selectedYears.length}
                        style={{ padding: '6px 4px', borderLeft: '1px solid var(--surface-border)', minWidth: `${selectedYears.length * 28}px` }}
                      >
                        {mName}
                      </th>
                    );
                  }
                  return (
                    <th key={mName} style={{ padding: '8px 6px', minWidth: '42px', borderLeft: '1px solid var(--surface-border)' }}>
                      {mName}
                    </th>
                  );
                })}

                {/* Colunas de Totais */}
                {selectedYears.length > 1 ? (
                  <>
                    <th rowSpan={subColumnMode === 'anos_expandidos' ? 2 : 1} style={{ padding: '8px 8px', minWidth: '55px', borderLeft: '1.5px solid var(--surface-border)', background: 'rgba(255,255,255,0.02)' }}>
                      {baseYear}
                    </th>
                    <th rowSpan={subColumnMode === 'anos_expandidos' ? 2 : 1} style={{ padding: '8px 8px', minWidth: '55px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: '900' }}>
                      {targetYear}
                    </th>
                    <th rowSpan={subColumnMode === 'anos_expandidos' ? 2 : 1} style={{ padding: '8px 10px', minWidth: '120px' }}>
                      COMPARATIVO % ({yearRangeLabel})
                    </th>
                  </>
                ) : (
                  <th style={{ padding: '8px 10px', minWidth: '80px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: '900' }}>
                    TOTAL ({selectedYears[0]})
                  </th>
                )}
              </tr>

              {/* Linha 2 do Cabeçalho (quando múltiplos anos com subcolunas expandidas) */}
              {selectedYears.length > 1 && subColumnMode === 'anos_expandidos' && (
                <tr style={{ background: 'rgba(255, 255, 255, 0.02)', color: 'var(--text-muted)', fontSize: '0.60rem', borderBottom: '1px solid var(--surface-border)' }}>
                  {selectedMonths.map(mIdx => {
                    const mName = ALL_MONTHS[mIdx];
                    return selectedYears.map((yr, yIdx) => (
                      <th
                        key={`${mName}-${yr}`}
                        style={{
                          padding: '3px 4px',
                          borderLeft: yIdx === 0 ? '1px solid var(--surface-border)' : 'none',
                          color: yr === targetYear ? '#10b981' : 'inherit',
                          fontWeight: yr === targetYear ? '800' : '500'
                        }}
                      >
                        {String(yr).slice(-2)}
                      </th>
                    ));
                  })}
                </tr>
              )}
            </thead>

            <tbody>
              {filteredData.map(z => {
                return z.itens.map((item, idx) => {
                  const valBase = getItemMonthsTotal(item, baseYear, selectedMonths);
                  const valTarget = getItemMonthsTotal(item, targetYear, selectedMonths);
                  const badge = getBadge(valBase, valTarget, true);

                  return (
                    <tr
                      key={`${z.zona}-${item.natureza}`}
                      style={{
                        borderBottom: '1px solid var(--surface-border)',
                        background: idx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.015)'
                      }}
                    >
                      {/* Célula de Zona (rowSpan para agrupar todas as naturezas) */}
                      {idx === 0 && (
                        <td
                          rowSpan={z.itens.length}
                          style={{
                            padding: '8px 10px',
                            textAlign: 'left',
                            fontWeight: '800',
                            color: ZONA_COLORS[z.zona] || '#10b981',
                            verticalAlign: 'top',
                            borderRight: '1px solid var(--surface-border)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin size={12} /> {z.zona}
                          </div>
                        </td>
                      )}

                      {/* Nome do Crime */}
                      <td style={{ padding: '5px 10px', textAlign: 'left', fontWeight: '600', color: 'var(--text-color)' }}>
                        {item.natureza}
                      </td>

                      {/* Células dos Meses Selecionados */}
                      {selectedMonths.map(mIdx => {
                        const mName = ALL_MONTHS[mIdx];

                        // Modo Anos Expandidos (exibe cada ano lado a lado)
                        if (selectedYears.length > 1 && subColumnMode === 'anos_expandidos') {
                          return selectedYears.map((yr, yIdx) => {
                            const val = item.meses?.[mName]?.[yr] ?? 0;
                            const isTarget = yr === targetYear;
                            return (
                              <td
                                key={`${mName}-${yr}`}
                                style={{
                                  padding: '5px 3px',
                                  borderLeft: yIdx === 0 ? '1px solid var(--surface-border)' : 'none',
                                  color: isTarget ? '#10b981' : (val > 0 ? 'var(--text-color)' : 'var(--text-muted)'),
                                  fontWeight: isTarget ? '700' : '400'
                                }}
                              >
                                {val}
                              </td>
                            );
                          });
                        }

                        // Modo Ano Único ou Foco no Ano Alvo
                        const activeYear = selectedYears.length === 1 ? selectedYears[0] : targetYear;
                        const val = item.meses?.[mName]?.[activeYear] ?? 0;
                        return (
                          <td
                            key={mName}
                            style={{
                              padding: '5px 4px',
                              borderLeft: '1px solid var(--surface-border)',
                              color: val > 0 ? '#10b981' : 'var(--text-muted)',
                              fontWeight: val > 0 ? '700' : '400'
                            }}
                          >
                            {val}
                          </td>
                        );
                      })}

                      {/* Células de Totais e Comparativo */}
                      {selectedYears.length > 1 ? (
                        <>
                          <td style={{ padding: '5px 6px', fontWeight: '600', color: 'var(--text-muted)', borderLeft: '1.5px solid var(--surface-border)', background: 'rgba(255,255,255,0.015)' }}>
                            {valBase}
                          </td>
                          <td style={{ padding: '5px 6px', fontWeight: '900', color: '#10b981', background: 'rgba(16, 185, 129, 0.08)' }}>
                            {valTarget}
                          </td>
                          <td style={{ padding: '4px 6px' }}>
                            <span style={{ ...badge.style, padding: '2px 6px', borderRadius: '5px', fontSize: '0.62rem', fontWeight: '800', whiteSpace: 'nowrap' }}>
                              {badge.text}
                            </span>
                          </td>
                        </>
                      ) : (
                        <td style={{ padding: '5px 6px', fontWeight: '900', color: '#10b981', borderLeft: '1.5px solid var(--surface-border)', background: 'rgba(16, 185, 129, 0.08)' }}>
                          {getItemMonthsTotal(item, selectedYears[0], selectedMonths)}
                        </td>
                      )}
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. VIEW: GRÁFICO COMPARATIVO MENSAL */}
      {/* ========================================================================= */}
      {viewMode === 'grafico' && (
        <div>
          {/* Controles do Gráfico */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)', fontWeight: '700' }}>CRIME NO GRÁFICO:</span>
              <select
                value={chartCrime}
                onChange={e => setChartCrime(e.target.value)}
                style={{
                  padding: '5px 10px',
                  borderRadius: '6px',
                  background: 'var(--surface-color)',
                  border: '1px solid var(--surface-border)',
                  color: 'var(--text-color)',
                  fontSize: '0.72rem',
                  fontWeight: '600',
                  outline: 'none'
                }}
              >
                <option value="TODOS">Todos os Crimes (Consolidado)</option>
                {availableCrimes.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                onClick={() => setChartType('bar')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '5px',
                  fontSize: '0.68rem',
                  fontWeight: '700',
                  border: chartType === 'bar' ? '1px solid #10b981' : '1px solid var(--surface-border)',
                  background: chartType === 'bar' ? '#10b981' : 'transparent',
                  color: chartType === 'bar' ? '#fff' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                Barras
              </button>
              <button
                onClick={() => setChartType('line')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '5px',
                  fontSize: '0.68rem',
                  fontWeight: '700',
                  border: chartType === 'line' ? '1px solid #10b981' : '1px solid var(--surface-border)',
                  background: chartType === 'line' ? '#10b981' : 'transparent',
                  color: chartType === 'line' ? '#fff' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                Linhas
              </button>
            </div>
          </div>

          <div style={{ height: '330px', width: '100%', background: 'var(--surface-color)', padding: '16px', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'bar' ? (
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
                  {selectedZona === 'TODAS' ? (
                    ZONA_NAMES.map(z => (
                      <Bar key={z} dataKey={`${z} (${targetYear})`} fill={ZONA_COLORS[z] || '#10b981'} radius={[3, 3, 0, 0]} />
                    ))
                  ) : (
                    <>
                      <Bar dataKey={`Ano ${baseYear}`} fill="#94a3b8" radius={[3, 3, 0, 0]} />
                      <Bar dataKey={`Ano ${targetYear}`} fill="#10b981" radius={[3, 3, 0, 0]} />
                    </>
                  )}
                </BarChart>
              ) : (
                <LineChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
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
                  {selectedZona === 'TODAS' ? (
                    ZONA_NAMES.map(z => (
                      <Line key={z} type="monotone" dataKey={`${z} (${targetYear})`} stroke={ZONA_COLORS[z] || '#10b981'} strokeWidth={2.5} dot={{ r: 3 }} />
                    ))
                  ) : (
                    <>
                      <Line type="monotone" dataKey={`Ano ${baseYear}`} stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
                      <Line type="monotone" dataKey={`Ano ${targetYear}`} stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} />
                    </>
                  )}
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. VIEW: IMPORTAR PDF / DADOS */}
      {/* ========================================================================= */}
      {viewMode === 'importar' && (
        <div style={{ background: 'var(--surface-color)', padding: '1.2rem', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
          <h3 style={{ fontSize: '0.9rem', fontWeight: '800', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <UploadCloud size={16} color="#10b981" /> Importar Novos Relatórios Mensais de Zonas (PDF)
          </h3>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            Selecione um arquivo PDF do CGD Indicadores (ex: <em>CGD INDICADORES - POR ZONA II - MANAUS - JAN A OUT - 2021 A 2026.pdf</em>) para extração automática e atualização no Firebase.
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
              cursor: isProcessing ? 'wait' : 'pointer'
            }}>
              <UploadCloud size={16} /> {isProcessing ? 'Lendo PDF...' : 'Selecionar Arquivo PDF'}
              <input type="file" accept=".pdf" onChange={handleFileUpload} disabled={isProcessing} style={{ display: 'none' }} />
            </label>
          </div>

          {importStatus && (
            <div style={{ fontSize: '0.75rem', color: '#10b981', marginBottom: '0.8rem', fontWeight: '600' }}>
              {importStatus}
            </div>
          )}

          <textarea
            value={importText}
            onChange={e => setImportText(e.target.value)}
            placeholder="Texto extraído do PDF..."
            style={{
              width: '100%',
              minHeight: '120px',
              padding: '10px',
              borderRadius: '8px',
              background: 'rgba(0,0,0,0.2)',
              border: '1px solid var(--surface-border)',
              color: 'var(--text-color)',
              fontSize: '0.72rem',
              fontFamily: 'monospace',
              outline: 'none',
              marginBottom: '0.8rem'
            }}
          />
        </div>
      )}

    </div>
  );
};

export default ZoneMonthlyIndicators;
