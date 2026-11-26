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

const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT'];
const ANOS = [2021, 2022, 2023, 2024, 2025, 2026];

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

export const ZoneMonthlyIndicators = () => {
  const [selectedZona, setSelectedZona] = useState('TODAS');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('tabela'); // 'tabela' | 'grafico' | 'importar'
  const [yearView, setYearView] = useState('comparativo'); // 'comparativo' (25 vs 26) | '2026' | '2025' | 'todos'
  const [chartCrime, setChartCrime] = useState('TODOS');
  const [chartType, setChartType] = useState('bar'); // 'bar' | 'line'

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

  // Totais por Zona
  const zoneSummaries = useMemo(() => {
    return monthlyData.map(z => {
      const tot2025 = z.itens.reduce((acc, curr) => acc + (curr.total2025 || 0), 0);
      const tot2026 = z.itens.reduce((acc, curr) => acc + (curr.total2026 || 0), 0);
      const diff = tot2026 - tot2025;
      const pct = tot2025 > 0 ? ((diff / tot2025) * 100).toFixed(1) : 0;
      const isReduction = diff <= 0;

      return {
        zona: z.zona,
        tot2025,
        tot2026,
        diff,
        pct: `${pct > 0 ? `+${pct}` : pct}%`,
        isReduction
      };
    });
  }, [monthlyData]);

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

  // Dados para Gráfico Comparativo Mensal
  const chartData = useMemo(() => {
    return MESES.map(mes => {
      const row = { mes };

      monthlyData.forEach(z => {
        if (selectedZona !== 'TODAS' && z.zona !== selectedZona) return;

        let val2025 = 0;
        let val2026 = 0;

        z.itens.forEach(item => {
          if (chartCrime !== 'TODOS' && item.natureza !== chartCrime) return;
          val2025 += (item.meses?.[mes]?.[2025] || 0);
          val2026 += (item.meses?.[mes]?.[2026] || 0);
        });

        if (selectedZona === 'TODAS') {
          row[`${z.zona} (2026)`] = val2026;
        } else {
          row['Ano 2025'] = (row['Ano 2025'] || 0) + val2025;
          row['Ano 2026'] = (row['Ano 2026'] || 0) + val2026;
        }
      });

      return row;
    });
  }, [monthlyData, selectedZona, chartCrime]);

  const renderBadge = (compText, tipo) => {
    const isGood = tipo === 'queda';
    const isNeutro = tipo === 'neutro' || compText.includes('NEUTRO');
    
    let bg = 'rgba(16, 185, 129, 0.15)';
    let color = '#10b981';
    let border = 'rgba(16, 185, 129, 0.3)';

    if (isNeutro) {
      bg = 'rgba(148, 163, 184, 0.15)';
      color = '#94a3b8';
      border = 'rgba(148, 163, 184, 0.3)';
    } else if (!isGood) {
      bg = 'rgba(239, 68, 68, 0.15)';
      color = '#ef4444';
      border = 'rgba(239, 68, 68, 0.3)';
    }

    return (
      <span style={{
        background: bg,
        color,
        border: `1px solid ${border}`,
        padding: '2px 6px',
        borderRadius: '5px',
        fontSize: '0.62rem',
        fontWeight: '800',
        whiteSpace: 'nowrap',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '2px'
      }}>
        {compText.includes('REGISTRO') ? (
          compText
        ) : (
          <>
            {compText} {isGood ? '👍' : (isNeutro ? '—' : '👎')}
          </>
        )}
      </span>
    );
  };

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
            background: 'linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)',
            padding: '10px',
            borderRadius: '12px',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(6, 182, 212, 0.3)'
          }}>
            <Calendar size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: '800', margin: 0, letterSpacing: '-0.5px' }}>
                INDICADORES POR ZONA - MESES
              </h2>
              <span style={{
                background: 'rgba(6, 182, 212, 0.15)',
                color: '#06b6d4',
                border: '1px solid rgba(6, 182, 212, 0.3)',
                padding: '2px 8px',
                borderRadius: '6px',
                fontSize: '0.65rem',
                fontWeight: '800',
                textTransform: 'uppercase'
              }}>
                JAN A OUT (2021 A 2026)
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: '3px 0 0 0' }}>
              CGD Indicadores oficiais com distribuição mês a mês e série histórica por região policial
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
              border: viewMode === 'tabela' ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
              background: viewMode === 'tabela' ? '#06b6d4' : 'transparent',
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
              border: viewMode === 'grafico' ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
              background: viewMode === 'grafico' ? '#06b6d4' : 'transparent',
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
              border: viewMode === 'importar' ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
              background: viewMode === 'importar' ? '#06b6d4' : 'transparent',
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

      {/* CARDS DE RESUMO POR ZONA (ESTILO IDÊNTICO AO DASHBOARD) */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
        gap: '0.8rem',
        marginBottom: '1.4rem'
      }}>
        {zoneSummaries.map(s => {
          const isSelected = selectedZona === s.zona;
          return (
            <div
              key={s.zona}
              onClick={() => setSelectedZona(selectedZona === s.zona ? 'TODAS' : s.zona)}
              style={{
                background: isSelected ? 'rgba(6, 182, 212, 0.12)' : 'var(--surface-color)',
                border: isSelected ? '1.5px solid #06b6d4' : '1px solid var(--surface-border)',
                borderRadius: '12px',
                padding: '0.9rem 1.1rem',
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: isSelected ? '0 4px 15px rgba(6, 182, 212, 0.2)' : 'none'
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
                <span style={{ fontSize: '1.45rem', fontWeight: '900', color: 'var(--text-color)' }}>
                  {s.tot2026.toLocaleString('pt-BR')}
                  <span style={{ fontSize: '0.68rem', fontWeight: '500', color: 'var(--text-muted)', marginLeft: '4px' }}>em 2026</span>
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {s.tot2025.toLocaleString('pt-BR')} <span style={{ fontSize: '0.60rem' }}>(2025)</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* BARRA DE FILTROS E MODO DE EXIBIÇÃO */}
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
                  border: isSel ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
                  background: isSel ? '#06b6d4' : 'transparent',
                  color: isSel ? '#fff' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                {z}
              </button>
            );
          })}
        </div>

        {/* Alternância de Colunas / Anos */}
        {viewMode === 'tabela' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700', marginRight: '3px' }}>
              ANOS NA TABELA:
            </span>
            <button
              onClick={() => setYearView('comparativo')}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.66rem',
                fontWeight: '700',
                border: yearView === 'comparativo' ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
                background: yearView === 'comparativo' ? '#06b6d4' : 'transparent',
                color: yearView === 'comparativo' ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
              title="Comparativo direto mês a mês de 2025 vs 2026"
            >
              2025 vs 2026
            </button>
            <button
              onClick={() => setYearView('2026')}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.66rem',
                fontWeight: '700',
                border: yearView === '2026' ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
                background: yearView === '2026' ? '#06b6d4' : 'transparent',
                color: yearView === '2026' ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              Apenas 2026
            </button>
            <button
              onClick={() => setYearView('todos')}
              style={{
                padding: '3px 8px',
                borderRadius: '5px',
                fontSize: '0.66rem',
                fontWeight: '700',
                border: yearView === 'todos' ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
                background: yearView === 'todos' ? '#06b6d4' : 'transparent',
                color: yearView === 'todos' ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
              title="Exibe todas as colunas de 2021 a 2026 para cada mês (Layout Oficial PDF)"
            >
              Todos (2021-2026)
            </button>
          </div>
        )}

        {/* Campo de Busca */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: '200px' }}>
          <Search size={14} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Buscar crime..."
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

      {/* VIEW: TABELA OFICIAL MENSAL */}
      {viewMode === 'tabela' && (
        <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--surface-border)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.70rem' }}>
            <thead>
              {/* Cabeçalho Superior */}
              <tr style={{ background: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-color)', fontWeight: '800', borderBottom: '1px solid var(--surface-border)' }}>
                <th rowSpan={yearView === 'todos' || yearView === 'comparativo' ? 2 : 1} style={{ padding: '8px 10px', textAlign: 'left', minWidth: '150px' }}>ZONA</th>
                <th rowSpan={yearView === 'todos' || yearView === 'comparativo' ? 2 : 1} style={{ padding: '8px 10px', textAlign: 'left', minWidth: '190px' }}>NATUREZA</th>

                {yearView === 'comparativo' && MESES.map(m => (
                  <th key={m} colSpan={2} style={{ padding: '6px 4px', borderLeft: '1px solid var(--surface-border)', minWidth: '60px' }}>{m}</th>
                ))}

                {yearView === 'todos' && MESES.map(m => (
                  <th key={m} colSpan={6} style={{ padding: '6px 4px', borderLeft: '1px solid var(--surface-border)', minWidth: '160px' }}>{m}</th>
                ))}

                {yearView === '2026' && MESES.map(m => (
                  <th key={m} style={{ padding: '8px 6px', minWidth: '40px' }}>{m}</th>
                ))}

                <th rowSpan={yearView === 'todos' || yearView === 'comparativo' ? 2 : 1} style={{ padding: '8px 8px', minWidth: '55px', background: 'rgba(255,255,255,0.02)' }}>2025</th>
                <th rowSpan={yearView === 'todos' || yearView === 'comparativo' ? 2 : 1} style={{ padding: '8px 8px', minWidth: '55px', background: 'rgba(6, 182, 212, 0.1)', color: '#06b6d4', fontWeight: '900' }}>2026</th>
                <th rowSpan={yearView === 'todos' || yearView === 'comparativo' ? 2 : 1} style={{ padding: '8px 10px', minWidth: '120px' }}>COMPARATIVO %</th>
              </tr>

              {/* Sub-cabeçalho de Anos por Mês */}
              {(yearView === 'comparativo' || yearView === 'todos') && (
                <tr style={{ background: 'rgba(255, 255, 255, 0.02)', color: 'var(--text-muted)', fontSize: '0.60rem', borderBottom: '1px solid var(--surface-border)' }}>
                  {yearView === 'comparativo' && MESES.map(m => (
                    <React.Fragment key={m}>
                      <th style={{ padding: '3px 4px', borderLeft: '1px solid var(--surface-border)' }}>25</th>
                      <th style={{ padding: '3px 4px', color: '#06b6d4', fontWeight: '800' }}>26</th>
                    </React.Fragment>
                  ))}

                  {yearView === 'todos' && MESES.map(m => (
                    <React.Fragment key={m}>
                      <th style={{ padding: '3px 3px', borderLeft: '1px solid var(--surface-border)' }}>21</th>
                      <th style={{ padding: '3px 3px' }}>22</th>
                      <th style={{ padding: '3px 3px' }}>23</th>
                      <th style={{ padding: '3px 3px' }}>24</th>
                      <th style={{ padding: '3px 3px' }}>25</th>
                      <th style={{ padding: '3px 3px', color: '#06b6d4', fontWeight: '800' }}>26</th>
                    </React.Fragment>
                  ))}
                </tr>
              )}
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
                            color: ZONA_COLORS[z.zona] || '#06b6d4',
                            verticalAlign: 'top',
                            borderRight: '1px solid var(--surface-border)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin size={12} /> {z.zona}
                          </div>
                        </td>
                      )}

                      <td style={{ padding: '5px 10px', textAlign: 'left', fontWeight: '600', color: 'var(--text-color)' }}>
                        {item.natureza}
                      </td>

                      {/* Modo 2025 vs 2026 */}
                      {yearView === 'comparativo' && MESES.map(m => {
                        const val25 = item.meses?.[m]?.[2025] ?? 0;
                        const val26 = item.meses?.[m]?.[2026] ?? 0;
                        return (
                          <React.Fragment key={m}>
                            <td style={{ padding: '5px 4px', borderLeft: '1px solid var(--surface-border)', color: 'var(--text-muted)' }}>
                              {val25}
                            </td>
                            <td style={{ padding: '5px 4px', color: val26 > 0 ? '#06b6d4' : 'var(--text-muted)', fontWeight: val26 > 0 ? '700' : '400' }}>
                              {val26}
                            </td>
                          </React.Fragment>
                        );
                      })}

                      {/* Modo Todos os Anos */}
                      {yearView === 'todos' && MESES.map(m => {
                        return ANOS.map((y, yIdx) => {
                          const val = item.meses?.[m]?.[y] ?? 0;
                          return (
                            <td
                              key={`${m}-${y}`}
                              style={{
                                padding: '5px 3px',
                                borderLeft: yIdx === 0 ? '1px solid var(--surface-border)' : 'none',
                                color: y === 2026 ? '#06b6d4' : (val > 0 ? 'var(--text-color)' : 'var(--text-muted)'),
                                fontWeight: y === 2026 ? '700' : '400'
                              }}
                            >
                              {val}
                            </td>
                          );
                        });
                      })}

                      {/* Modo Apenas 2026 */}
                      {yearView === '2026' && MESES.map(m => {
                        const val26 = item.meses?.[m]?.[2026] ?? 0;
                        return (
                          <td key={m} style={{ padding: '5px 4px', color: val26 > 0 ? '#06b6d4' : 'var(--text-muted)', fontWeight: val26 > 0 ? '700' : '400' }}>
                            {val26}
                          </td>
                        );
                      })}

                      {/* Totais e Comparativo */}
                      <td style={{ padding: '5px 6px', fontWeight: '600', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.015)' }}>
                        {item.total2025}
                      </td>
                      <td style={{ padding: '5px 6px', fontWeight: '900', color: '#06b6d4', background: 'rgba(6, 182, 212, 0.08)' }}>
                        {item.total2026}
                      </td>
                      <td style={{ padding: '4px 6px' }}>
                        {renderBadge(item.comp, item.tipo)}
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
                  border: chartType === 'bar' ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
                  background: chartType === 'bar' ? '#06b6d4' : 'transparent',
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
                  border: chartType === 'line' ? '1px solid #06b6d4' : '1px solid var(--surface-border)',
                  background: chartType === 'line' ? '#06b6d4' : 'transparent',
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
                      <Bar key={z} dataKey={`${z} (2026)`} fill={ZONA_COLORS[z] || '#06b6d4'} radius={[3, 3, 0, 0]} />
                    ))
                  ) : (
                    <>
                      <Bar dataKey="Ano 2025" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Ano 2026" fill="#06b6d4" radius={[3, 3, 0, 0]} />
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
                      <Line key={z} type="monotone" dataKey={`${z} (2026)`} stroke={ZONA_COLORS[z] || '#06b6d4'} strokeWidth={2.5} dot={{ r: 3 }} />
                    ))
                  ) : (
                    <>
                      <Line type="monotone" dataKey="Ano 2025" stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="Ano 2026" stroke="#06b6d4" strokeWidth={3} dot={{ r: 4 }} />
                    </>
                  )}
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* VIEW: IMPORTAR PDF / DADOS */}
      {viewMode === 'importar' && (
        <div style={{ background: 'var(--surface-color)', padding: '1.2rem', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
          <h3 style={{ fontSize: '0.9rem', fontWeight: '800', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <UploadCloud size={16} color="#06b6d4" /> Importar Novos Relatórios Mensais de Zonas (PDF)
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
              background: '#06b6d4',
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
            <div style={{ fontSize: '0.75rem', color: '#06b6d4', marginBottom: '0.8rem', fontWeight: '600' }}>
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
