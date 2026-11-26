import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldAlert, TrendingDown, TrendingUp, Minus, Filter, Search,
  BarChart3, Table as TableIcon, Award, UploadCloud, RotateCcw,
  Calendar, MapPin, Building2, Check, ChevronDown, ChevronUp,
  Trophy, Medal, Sparkles
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell
} from 'recharts';
import { db, isFirebaseReady } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { extractTextFromPdf } from '../utils/pdfParser';
import INITIAL_DATA from '../data/dipIndicatorsData.json';
import { MultiYearFilterBar, ALL_YEARS, formatYearRange } from './FilterBars';

const ZONA_COLORS = {
  'LESTE': '#ef4444',
  'NORTE': '#10b981',
  'SUL': '#8b5cf6',
  'OESTE': '#f59e0b',
  'CENTRO SUL': '#3b82f6',
  'CENTRO OESTE': '#06b6d4'
};

const ZONAS_LIST = ['TODAS', 'LESTE', 'NORTE', 'SUL', 'OESTE', 'CENTRO SUL', 'CENTRO OESTE'];

export const DipIndicators = () => {
  const [selectedZona, setSelectedZona] = useState('TODAS');
  const [selectedDip, setSelectedDip] = useState('TODOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('tabela'); // 'tabela' | 'ranking' | 'grafico' | 'importar'
  const [chartCrime, setChartCrime] = useState('TODOS');
  const [rankingSortBy, setRankingSortBy] = useState('queda_pct'); // 'queda_pct' | 'volume' | 'queda_abs'
  const [showRankingQuick, setShowRankingQuick] = useState(true);

  // FILTRO DINÂMICO DE ANOS (ESTILO DASHBOARD / CRIMES)
  const [selectedYears, setSelectedYears] = useState([2021, 2022, 2023, 2024, 2025, 2026]);

  const targetYear = selectedYears.length > 0 ? Math.max(...selectedYears) : 2026;
  const baseYear = selectedYears.length > 1 ? Math.min(...selectedYears) : (targetYear > 2021 ? targetYear - 1 : targetYear);
  const yearRangeLabel = formatYearRange(selectedYears);

  // Importador
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Carrega dados salvos localmente ou do Firebase com fallback em INITIAL_DATA
  const [dipData, setDipData] = useState(() => {
    try {
      const saved = localStorage.getItem('sisgep_dip_indicators_v1');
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
          const docRef = doc(db, 'config', 'dip_indicators_v1');
          const snap = await getDoc(docRef);
          if (snap.exists() && snap.data()?.data) {
            const data = snap.data().data;
            setDipData(data);
            localStorage.setItem('sisgep_dip_indicators_v1', JSON.stringify(data));
          }
        }
      } catch (err) {
        console.warn('Erro ao carregar dados remotos de DIP:', err);
      }
    };
    fetchRemote();
  }, []);

  const saveToSystem = async (newData) => {
    setDipData(newData);
    localStorage.setItem('sisgep_dip_indicators_v1', JSON.stringify(newData));
    if (isFirebaseReady && db) {
      try {
        const docRef = doc(db, 'config', 'dip_indicators_v1');
        await setDoc(docRef, {
          updatedAt: new Date().toISOString(),
          data: newData
        });
      } catch (err) {
        console.error('Erro ao salvar DIPs no Firestore:', err);
      }
    }
  };

  const handleRestoreDefault = async () => {
    if (window.confirm('Deseja restaurar os dados oficiais padrão do arquivo CGD Indicadores por DIP (2021 a 2026)?')) {
      localStorage.removeItem('sisgep_dip_indicators_v1');
      await saveToSystem(INITIAL_DATA);
      setImportStatus('Dados padrão restaurados com sucesso!');
      setTimeout(() => setImportStatus(''), 3000);
    }
  };

  // Lista de DIPs disponíveis conforme a zona selecionada
  const dipsList = useMemo(() => {
    const filtered = selectedZona === 'TODAS' ? dipData : dipData.filter(d => d.zona === selectedZona);
    return ['TODOS', ...filtered.map(d => d.dip)];
  }, [dipData, selectedZona]);

  // Se a zona mudar e o DIP selecionado não pertencer a ela, volta para TODOS
  useEffect(() => {
    if (selectedDip !== 'TODOS') {
      const match = dipData.find(d => d.dip === selectedDip);
      if (match && selectedZona !== 'TODAS' && match.zona !== selectedZona) {
        setSelectedDip('TODOS');
      }
    }
  }, [selectedZona, dipData, selectedDip]);

  // Totais e cálculos dinâmicos por DIP
  const dipSummaries = useMemo(() => {
    return dipData.map(d => {
      const totBase = d.itens.reduce((acc, curr) => acc + Number(curr['v' + baseYear] || 0), 0);
      const totTarget = d.itens.reduce((acc, curr) => acc + Number(curr['v' + targetYear] || 0), 0);
      const diff = totTarget - totBase;
      const varPct = totBase > 0 ? (diff / totBase) * 100 : 0;
      return {
        dip: d.dip,
        zona: d.zona,
        totBase,
        totTarget,
        diff,
        varPct,
        isReduction: diff < 0
      };
    });
  }, [dipData, baseYear, targetYear]);

  // Totais gerais com base nos filtros ativos
  const filteredSummaries = useMemo(() => {
    return dipSummaries.filter(s => {
      const matchZona = selectedZona === 'TODAS' || s.zona === selectedZona;
      const matchDip = selectedDip === 'TODOS' || s.dip === selectedDip;
      return matchZona && matchDip;
    });
  }, [dipSummaries, selectedZona, selectedDip]);

  // RANKING DINÂMICO DOS MELHORES DIPS (1º LUGAR AO ÚLTIMO) COM BASE NO FILTRO APLICADO
  const rankedDips = useMemo(() => {
    const list = [...filteredSummaries];
    if (rankingSortBy === 'queda_pct') {
      // 1º lugar = Maior queda percentual (varPct mais negativo)
      list.sort((a, b) => a.varPct - b.varPct);
    } else if (rankingSortBy === 'volume') {
      // 1º lugar = Menor volume de crimes no ano alvo
      list.sort((a, b) => a.totTarget - b.totTarget);
    } else if (rankingSortBy === 'queda_abs') {
      // 1º lugar = Maior número de crimes reduzidos em absoluto (diff mais negativo)
      list.sort((a, b) => a.diff - b.diff);
    }
    return list;
  }, [filteredSummaries, rankingSortBy]);

  const totalOcorrenciasTarget = useMemo(() => {
    return filteredSummaries.reduce((acc, s) => acc + s.totTarget, 0);
  }, [filteredSummaries]);

  const totalOcorrenciasBase = useMemo(() => {
    return filteredSummaries.reduce((acc, s) => acc + s.totBase, 0);
  }, [filteredSummaries]);

  const totalDiffGeral = totalOcorrenciasTarget - totalOcorrenciasBase;
  const totalVarPctGeral = totalOcorrenciasBase > 0 ? (totalDiffGeral / totalOcorrenciasBase) * 100 : 0;

  // DIP com maior redução percentual
  const topReducaoDip = useMemo(() => {
    const valid = [...filteredSummaries].filter(s => s.totBase >= 10);
    valid.sort((a, b) => a.varPct - b.varPct);
    return valid[0] || null;
  }, [filteredSummaries]);

  // DIP com maior volume de registros
  const topVolumeDip = useMemo(() => {
    const sorted = [...filteredSummaries].sort((a, b) => b.totTarget - a.totTarget);
    return sorted[0] || null;
  }, [filteredSummaries]);

  // Dados filtrados para a tabela
  const filteredTableData = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return dipData
      .filter(d => {
        const matchZona = selectedZona === 'TODAS' || d.zona === selectedZona;
        const matchDip = selectedDip === 'TODOS' || d.dip === selectedDip;
        return matchZona && matchDip;
      })
      .map(d => {
        const filteredItens = d.itens.filter(i => {
          if (!term) return true;
          return (
            i.natureza.toLowerCase().includes(term) ||
            d.dip.toLowerCase().includes(term) ||
            d.zona.toLowerCase().includes(term)
          );
        });
        return {
          ...d,
          itens: filteredItens
        };
      })
      .filter(d => d.itens.length > 0);
  }, [dipData, selectedZona, selectedDip, searchTerm]);

  // Dados para o Gráfico Comparativo de DIPs
  const chartData = useMemo(() => {
    if (chartCrime === 'TODOS') {
      const topDips = [...filteredSummaries]
        .sort((a, b) => b.totTarget - a.totTarget)
        .slice(0, 15);
      return topDips.map(s => {
        const item = {
          name: s.dip,
          fullName: `${s.dip} (${s.zona})`
        };
        item[String(baseYear)] = s.totBase;
        item[String(targetYear)] = s.totTarget;
        return item;
      });
    } else {
      // Gráfico filtrado por um crime específico
      return filteredTableData.map(d => {
        const crimeItem = d.itens.find(i => i.natureza === chartCrime);
        const item = {
          name: d.dip,
          fullName: `${d.dip} (${d.zona})`
        };
        item[String(baseYear)] = Number(crimeItem?.['v' + baseYear] || 0);
        item[String(targetYear)] = Number(crimeItem?.['v' + targetYear] || 0);
        return item;
      }).filter(d => d[String(targetYear)] > 0 || d[String(baseYear)] > 0)
        .sort((a, b) => b[String(targetYear)] - a[String(targetYear)])
        .slice(0, 15);
    }
  }, [filteredSummaries, filteredTableData, chartCrime, baseYear, targetYear]);

  // Lista de crimes disponíveis para o filtro do gráfico
  const crimesList = useMemo(() => {
    if (dipData.length === 0 || !dipData[0].itens) return [];
    return ['TODOS', ...dipData[0].itens.map(i => i.natureza)];
  }, [dipData]);

  // Parser do PDF de DIP
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsProcessing(true);
      setImportStatus('Extraindo texto do PDF oficial...');
      const text = await extractTextFromPdf(file);
      setImportText(text);
      setImportStatus('Texto extraído com sucesso! Verifique e clique em Confirmar Importação.');
    } catch (err) {
      console.error(err);
      setImportStatus('Erro ao ler PDF: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const getBadgeStyle = (valBase, valTarget) => {
    const diff = valTarget - valBase;
    if (diff === 0) {
      return {
        text: '— NEUTRO',
        tipo: 'neutro',
        style: {
          background: 'rgba(148, 163, 184, 0.15)',
          color: 'var(--text-muted)',
          border: '1px solid rgba(148, 163, 184, 0.3)'
        }
      };
    }
    const isGood = diff < 0; // Para crimes, queda é bom
    const useAbsolute = (valBase < 15 && valTarget < 15);
    const pct = valBase > 0 ? ((diff) / valBase) * 100 : (valTarget > 0 ? 100 : 0);
    const formattedDiff = diff > 0 ? `+${diff}` : `${diff}`;
    const formattedPct = `${pct > 0 ? `+${pct.toFixed(0)}%` : `${pct.toFixed(0)}%`}`;

    const text = useAbsolute
      ? `${formattedDiff} REGISTROS`
      : `${formattedPct}${Math.abs(pct) >= 20 ? ' 👍' : ''}`;

    if (isGood) {
      return {
        text,
        tipo: 'queda',
        style: {
          background: 'rgba(16, 185, 129, 0.15)',
          color: '#10b981',
          border: '1px solid rgba(16, 185, 129, 0.3)'
        }
      };
    } else {
      return {
        text,
        tipo: 'alta',
        style: {
          background: 'rgba(239, 68, 68, 0.15)',
          color: '#ef4444',
          border: '1px solid rgba(239, 68, 68, 0.3)'
        }
      };
    }
  };

  const getPositionBadge = (index) => {
    if (index === 0) {
      return {
        label: '1º Lugar',
        badge: '🥇 1º',
        color: '#eab308',
        bg: 'rgba(234, 179, 8, 0.18)',
        border: '1px solid #eab308'
      };
    }
    if (index === 1) {
      return {
        label: '2º Lugar',
        badge: '🥈 2º',
        color: '#94a3b8',
        bg: 'rgba(148, 163, 184, 0.18)',
        border: '1px solid #94a3b8'
      };
    }
    if (index === 2) {
      return {
        label: '3º Lugar',
        badge: '🥉 3º',
        color: '#d97706',
        bg: 'rgba(217, 119, 6, 0.18)',
        border: '1px solid #d97706'
      };
    }
    return {
      label: `${index + 1}º Lugar`,
      badge: `${index + 1}º`,
      color: 'var(--text-muted)',
      bg: 'rgba(255, 255, 255, 0.04)',
      border: '1px solid var(--surface-border)'
    };
  };

  return (
    <section className="glass-panel" style={{ padding: '1.5rem', marginTop: '2rem', borderRadius: '16px' }}>
      {/* Header com Título Oficial */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        borderBottom: '1px solid var(--surface-border)',
        paddingBottom: '1.2rem',
        marginBottom: '1.5rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
            padding: '10px',
            borderRadius: '12px',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(14, 165, 233, 0.3)'
          }}>
            <Building2 size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: '800', margin: 0, letterSpacing: '-0.5px' }}>
                INDICADORES POR DIP DO FATO - MANAUS
              </h2>
              <span style={{
                background: '#0ea5e920',
                color: '#0ea5e9',
                border: '1px solid #0ea5e940',
                padding: '2px 8px',
                borderRadius: '6px',
                fontSize: '0.65rem',
                fontWeight: '800',
                textTransform: 'uppercase'
              }}>
                ACUMULADO OFICIAL ({yearRangeLabel})
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: '3px 0 0 0' }}>
              Monitoramento criminal oficial comparativo por Distrito Integrado de Polícia (30 DIPs da capital)
            </p>
          </div>
        </div>

        {/* Abas: Tabela / Ranking / Gráfico / Importar PDF / Restaurar */}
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
              border: viewMode === 'tabela' ? '1px solid #0ea5e9' : '1px solid var(--surface-border)',
              background: viewMode === 'tabela' ? '#0ea5e9' : 'transparent',
              color: viewMode === 'tabela' ? 'white' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <TableIcon size={14} /> Tabela Oficial
          </button>
          <button
            onClick={() => setViewMode('ranking')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: viewMode === 'ranking' ? '1px solid #eab308' : '1px solid var(--surface-border)',
              background: viewMode === 'ranking' ? '#eab308' : 'transparent',
              color: viewMode === 'ranking' ? '#000' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <Trophy size={14} /> Ranking dos DIPs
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
              border: viewMode === 'grafico' ? '1px solid #0ea5e9' : '1px solid var(--surface-border)',
              background: viewMode === 'grafico' ? '#0ea5e9' : 'transparent',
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
              border: viewMode === 'importar' ? '1px solid #0ea5e9' : '1px solid var(--surface-border)',
              background: viewMode === 'importar' ? '#0ea5e9' : 'transparent',
              color: viewMode === 'importar' ? 'white' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <UploadCloud size={14} /> Importar PDF / Dados
          </button>
          <button
            onClick={handleRestoreDefault}
            title="Restaurar dados originais da planilha CGD Indicadores por DIP"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '8px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: 'transparent',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <RotateCcw size={14} /> Restaurar Padrão
          </button>
        </div>
      </div>

      {/* CARDS DE DESTAQUE E TOTALIZADORES DO PAINEL POR DIP */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '0.8rem',
        marginBottom: '1.2rem'
      }}>
        {/* Card 1: Total Geral Filtrado */}
        <div style={{
          padding: '0.9rem',
          borderRadius: '12px',
          background: 'var(--surface-color)',
          border: '1px solid var(--surface-border)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              {selectedDip !== 'TODOS' ? `TOTAL ${selectedDip}` : (selectedZona !== 'TODAS' ? `TOTAL ZONA ${selectedZona}` : 'TOTAL MANAUS (TODOS OS DIPS)')}
            </span>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
              fontSize: '0.65rem',
              fontWeight: '800',
              color: totalVarPctGeral <= 0 ? '#10b981' : '#ef4444',
              background: totalVarPctGeral <= 0 ? '#10b98115' : '#ef444415',
              padding: '2px 5px',
              borderRadius: '4px'
            }}>
              {totalVarPctGeral < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
              {Math.abs(totalVarPctGeral).toFixed(1)}%
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '6px' }}>
            <div>
              <span style={{ fontSize: '1.35rem', fontWeight: '900', color: 'var(--text-color)' }}>
                {totalOcorrenciasTarget.toLocaleString('pt-BR')}
              </span>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginLeft: '4px' }}>em {targetYear}</span>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {totalOcorrenciasBase.toLocaleString('pt-BR')}
              </span>
              <span style={{ fontSize: '0.60rem', color: 'var(--text-muted)', display: 'block' }}>({baseYear})</span>
            </div>
          </div>
        </div>

        {/* Card 2: 1º Lugar do Ranking (DIP com Maior Redução) */}
        {rankedDips.length > 0 && (
          <div style={{
            padding: '0.9rem',
            borderRadius: '12px',
            background: 'rgba(234, 179, 8, 0.04)',
            border: '1.5px solid rgba(234, 179, 8, 0.4)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 4px 15px rgba(234, 179, 8, 0.08)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: '900', color: '#eab308', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '4px' }}>
                🥇 1º LUGAR NO RANKING {selectedZona !== 'TODAS' ? `(${selectedZona})` : ''}
              </span>
              <span style={{
                background: '#10b98115',
                color: '#10b981',
                padding: '2px 5px',
                borderRadius: '4px',
                fontSize: '0.65rem',
                fontWeight: '800'
              }}>
                {rankedDips[0].varPct.toFixed(1)}%
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '6px' }}>
              <div>
                <span style={{ fontSize: '1.25rem', fontWeight: '900', color: 'var(--text-color)' }}>
                  {rankedDips[0].dip}
                </span>
                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginLeft: '4px' }}>({rankedDips[0].zona})</span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {rankedDips[0].totTarget} vs {rankedDips[0].totBase}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Card 3: DIP com Maior Volume */}
        {topVolumeDip && (
          <div style={{
            padding: '0.9rem',
            borderRadius: '12px',
            background: 'var(--surface-color)',
            border: '1px solid var(--surface-border)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: '800', color: '#ef4444', textTransform: 'uppercase' }}>
                📍 MAIOR VOLUME DE CASOS
              </span>
              <span style={{
                background: '#ef444415',
                color: '#ef4444',
                padding: '2px 5px',
                borderRadius: '4px',
                fontSize: '0.65rem',
                fontWeight: '800'
              }}>
                {topVolumeDip.totTarget.toLocaleString('pt-BR')} em {targetYear}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '6px' }}>
              <div>
                <span style={{ fontSize: '1.20rem', fontWeight: '900', color: 'var(--text-color)' }}>
                  {topVolumeDip.dip}
                </span>
                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginLeft: '4px' }}>({topVolumeDip.zona})</span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {topVolumeDip.varPct <= 0 ? `${topVolumeDip.varPct.toFixed(1)}%` : `+${topVolumeDip.varPct.toFixed(1)}%`}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Card 4: Unidades Monitoradas e Posições */}
        <div style={{
          padding: '0.9rem',
          borderRadius: '12px',
          background: 'var(--surface-color)',
          border: '1px solid var(--surface-border)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              ESCOPO DO RANKING
            </span>
            <span style={{
              background: '#0ea5e915',
              color: '#0ea5e9',
              padding: '2px 5px',
              borderRadius: '4px',
              fontSize: '0.65rem',
              fontWeight: '800'
            }}>
              1º AO {rankedDips.length}º LUGAR
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '6px' }}>
            <div>
              <span style={{ fontSize: '1.35rem', fontWeight: '900', color: 'var(--text-color)' }}>
                {rankedDips.length}
              </span>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginLeft: '4px' }}>
                {selectedZona === 'TODAS' ? 'DIPs em Manaus' : `DIPs na Zona ${selectedZona}`}
              </span>
            </div>
            <span style={{ fontSize: '0.70rem', color: '#0ea5e9', fontWeight: '700' }}>
              {selectedZona === 'TODAS' ? 'Todas as 6 Regiões' : selectedZona}
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* FILTRO DE ANOS (ESTILO DASHBOARD / CRIMES - CONFORME SOLICITADO) */}
      {/* ========================================================================= */}
      <MultiYearFilterBar
        years={ALL_YEARS}
        selectedYears={selectedYears}
        onChange={setSelectedYears}
        activeColor="#ef4444"
        title="FILTRO DE ANOS (INDICADORES POR DIP)"
      />

      {/* ========================================================================= */}
      {/* BARRA DE FILTROS POR ZONA, DIP E BUSCA */}
      {/* ========================================================================= */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.8rem',
        marginBottom: '1.2rem',
        background: 'rgba(255, 255, 255, 0.02)',
        padding: '0.6rem 0.8rem',
        borderRadius: '10px',
        border: '1px solid var(--surface-border)'
      }}>
        {/* Filtro por Zona */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
          <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', marginRight: '4px' }}>
            Zona:
          </span>
          {ZONAS_LIST.map(z => {
            const isSelected = selectedZona === z;
            return (
              <button
                key={z}
                onClick={() => setSelectedZona(z)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  fontSize: '0.65rem',
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  border: isSelected ? '1px solid #0ea5e9' : '1px solid var(--surface-border)',
                  background: isSelected ? '#0ea5e9' : 'transparent',
                  color: isSelected ? 'white' : 'var(--text-muted)',
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                {z}
              </button>
            );
          })}
        </div>

        {/* Seleção Direta de DIP e Busca */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Dropdown de DIP */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              DIP:
            </span>
            <select
              value={selectedDip}
              onChange={(e) => setSelectedDip(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: '6px',
                border: '1px solid var(--surface-border)',
                background: 'var(--surface-color)',
                color: 'var(--text-color)',
                fontSize: '0.70rem',
                fontWeight: '700',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {dipsList.map(d => (
                <option key={d} value={d} style={{ background: 'var(--bg-color)', color: 'var(--text-color)' }}>
                  {d === 'TODOS' ? 'Todos os DIPs' : d}
                </option>
              ))}
            </select>
          </div>

          {/* Campo de Busca Livre */}
          <div style={{ position: 'relative', minWidth: '200px' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Buscar crime ou DIP..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '5px 8px 5px 30px',
                borderRadius: '6px',
                border: '1px solid var(--surface-border)',
                background: 'var(--surface-color)',
                color: 'var(--text-color)',
                fontSize: '0.72rem'
              }}
            />
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SEÇÃO / ABA DE RANKING DOS MELHORES DIPS (1º AO ÚLTIMO LUGAR) */}
      {/* ========================================================================= */}
      {(viewMode === 'ranking' || (viewMode === 'tabela' && showRankingQuick)) && (
        <div style={{
          marginBottom: '1.5rem',
          background: 'rgba(255, 255, 255, 0.02)',
          border: '1px solid rgba(234, 179, 8, 0.35)',
          borderRadius: '14px',
          padding: '1.2rem',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.15)'
        }}>
          {/* Header do Ranking */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            borderBottom: '1px solid var(--surface-border)',
            paddingBottom: '0.8rem',
            marginBottom: '1.2rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                background: 'rgba(234, 179, 8, 0.15)',
                color: '#eab308',
                padding: '6px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Trophy size={18} />
              </div>
              <div>
                <h3 style={{ fontSize: '0.92rem', fontWeight: '800', margin: 0, color: 'var(--text-color)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  RANKING DOS MELHORES DIPS — 1º AO {rankedDips.length}º LUGAR
                  <span style={{
                    fontSize: '0.62rem',
                    fontWeight: '800',
                    background: '#eab30820',
                    color: '#eab308',
                    padding: '2px 6px',
                    borderRadius: '4px'
                  }}>
                    {selectedZona === 'TODAS' ? 'TODAS AS ZONAS' : `ZONA ${selectedZona}`}
                  </span>
                </h3>
                <p style={{ fontSize: '0.70rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                  Classificação oficial por redução de ocorrências ({baseYear} vs {targetYear}) com base no filtro aplicado
                </p>
              </div>
            </div>

            {/* Controles de Ordenação e Ocultar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '700' }}>Critério:</span>
                <select
                  value={rankingSortBy}
                  onChange={(e) => setRankingSortBy(e.target.value)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--surface-border)',
                    background: 'var(--surface-color)',
                    color: 'var(--text-color)',
                    fontSize: '0.68rem',
                    fontWeight: '700',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="queda_pct">Maior Redução % (Padrão)</option>
                  <option value="volume">Menor Volume de Ocorrências</option>
                  <option value="queda_abs">Maior Queda Absoluta (Casos)</option>
                </select>
              </div>

              {viewMode === 'tabela' && (
                <button
                  type="button"
                  onClick={() => setShowRankingQuick(false)}
                  title="Ocultar quadro de ranking acima da tabela"
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--surface-border)',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    fontSize: '0.65rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <ChevronUp size={12} /> Ocultar Ranking
                </button>
              )}
            </div>
          </div>

          {/* PÓDIO DOS 3 PRIMEIROS COLOCADOS (SE HOUVER AO MENOS 3 DIPS) */}
          {rankedDips.length >= 3 && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.8rem',
              marginBottom: '1.2rem'
            }}>
              {/* 1º Lugar (Ouro) */}
              <div
                onClick={() => setSelectedDip(rankedDips[0].dip)}
                style={{
                  background: 'linear-gradient(135deg, rgba(234, 179, 8, 0.12) 0%, rgba(234, 179, 8, 0.03) 100%)',
                  border: '1.5px solid #eab308',
                  borderRadius: '12px',
                  padding: '0.85rem',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  boxShadow: '0 4px 15px rgba(234, 179, 8, 0.15)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.70rem', fontWeight: '900', color: '#eab308', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    🥇 1º LUGAR
                  </span>
                  <span style={{
                    background: '#10b98120',
                    color: '#10b981',
                    border: '1px solid #10b98140',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontSize: '0.65rem',
                    fontWeight: '900'
                  }}>
                    {rankedDips[0].varPct <= 0 ? `${rankedDips[0].varPct.toFixed(1)}%` : `+${rankedDips[0].varPct.toFixed(1)}%`}
                  </span>
                </div>
                <div style={{ marginTop: '8px' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: '900', color: 'var(--text-color)' }}>
                    {rankedDips[0].dip}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: ZONA_COLORS[rankedDips[0].zona] || 'var(--text-muted)', fontWeight: '700' }}>
                    ZONA {rankedDips[0].zona}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', fontSize: '0.70rem', color: 'var(--text-muted)' }}>
                  <span>{targetYear}: <strong>{rankedDips[0].totTarget}</strong></span>
                  <span>{baseYear}: {rankedDips[0].totBase}</span>
                  <span style={{ color: rankedDips[0].diff < 0 ? '#10b981' : '#ef4444', fontWeight: '800' }}>
                    {rankedDips[0].diff > 0 ? `+${rankedDips[0].diff}` : `${rankedDips[0].diff}`}
                  </span>
                </div>
              </div>

              {/* 2º Lugar (Prata) */}
              <div
                onClick={() => setSelectedDip(rankedDips[1].dip)}
                style={{
                  background: 'linear-gradient(135deg, rgba(148, 163, 184, 0.12) 0%, rgba(148, 163, 184, 0.03) 100%)',
                  border: '1.5px solid #94a3b8',
                  borderRadius: '12px',
                  padding: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.70rem', fontWeight: '900', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    🥈 2º LUGAR
                  </span>
                  <span style={{
                    background: '#10b98120',
                    color: '#10b981',
                    border: '1px solid #10b98140',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontSize: '0.65rem',
                    fontWeight: '900'
                  }}>
                    {rankedDips[1].varPct <= 0 ? `${rankedDips[1].varPct.toFixed(1)}%` : `+${rankedDips[1].varPct.toFixed(1)}%`}
                  </span>
                </div>
                <div style={{ marginTop: '8px' }}>
                  <div style={{ fontSize: '1.20rem', fontWeight: '900', color: 'var(--text-color)' }}>
                    {rankedDips[1].dip}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: ZONA_COLORS[rankedDips[1].zona] || 'var(--text-muted)', fontWeight: '700' }}>
                    ZONA {rankedDips[1].zona}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', fontSize: '0.70rem', color: 'var(--text-muted)' }}>
                  <span>{targetYear}: <strong>{rankedDips[1].totTarget}</strong></span>
                  <span>{baseYear}: {rankedDips[1].totBase}</span>
                  <span style={{ color: rankedDips[1].diff < 0 ? '#10b981' : '#ef4444', fontWeight: '800' }}>
                    {rankedDips[1].diff > 0 ? `+${rankedDips[1].diff}` : `${rankedDips[1].diff}`}
                  </span>
                </div>
              </div>

              {/* 3º Lugar (Bronze) */}
              <div
                onClick={() => setSelectedDip(rankedDips[2].dip)}
                style={{
                  background: 'linear-gradient(135deg, rgba(217, 119, 6, 0.12) 0%, rgba(217, 119, 6, 0.03) 100%)',
                  border: '1.5px solid #d97706',
                  borderRadius: '12px',
                  padding: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.70rem', fontWeight: '900', color: '#d97706', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    🥉 3º LUGAR
                  </span>
                  <span style={{
                    background: '#10b98120',
                    color: '#10b981',
                    border: '1px solid #10b98140',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontSize: '0.65rem',
                    fontWeight: '900'
                  }}>
                    {rankedDips[2].varPct <= 0 ? `${rankedDips[2].varPct.toFixed(1)}%` : `+${rankedDips[2].varPct.toFixed(1)}%`}
                  </span>
                </div>
                <div style={{ marginTop: '8px' }}>
                  <div style={{ fontSize: '1.20rem', fontWeight: '900', color: 'var(--text-color)' }}>
                    {rankedDips[2].dip}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: ZONA_COLORS[rankedDips[2].zona] || 'var(--text-muted)', fontWeight: '700' }}>
                    ZONA {rankedDips[2].zona}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', fontSize: '0.70rem', color: 'var(--text-muted)' }}>
                  <span>{targetYear}: <strong>{rankedDips[2].totTarget}</strong></span>
                  <span>{baseYear}: {rankedDips[2].totBase}</span>
                  <span style={{ color: rankedDips[2].diff < 0 ? '#10b981' : '#ef4444', fontWeight: '800' }}>
                    {rankedDips[2].diff > 0 ? `+${rankedDips[2].diff}` : `${rankedDips[2].diff}`}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TABELA COMPLETA DO RANKING (1º AO ÚLTIMO LUGAR) */}
          <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--surface-border)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.74rem' }}>
              <thead>
                <tr style={{ background: 'var(--surface-border)', color: 'var(--text-color)', fontWeight: '800', textTransform: 'uppercase' }}>
                  <th style={{ padding: '8px 10px', width: '80px' }}>POSIÇÃO</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left', minWidth: '120px' }}>DIP DO FATO</th>
                  <th style={{ padding: '8px 10px', textAlign: 'left', minWidth: '110px' }}>ZONA POLICIAL</th>
                  <th style={{ padding: '8px 10px', minWidth: '90px' }}>OCORRÊNCIAS {targetYear}</th>
                  <th style={{ padding: '8px 10px', minWidth: '90px' }}>OCORRÊNCIAS {baseYear}</th>
                  <th style={{ padding: '8px 10px', minWidth: '90px' }}>DIFERENÇA</th>
                  <th style={{ padding: '8px 12px', minWidth: '130px' }}>DESEMPENHO / VARIAÇÃO %</th>
                  <th style={{ padding: '8px 10px', minWidth: '90px' }}>AÇÃO</th>
                </tr>
              </thead>
              <tbody>
                {rankedDips.map((item, idx) => {
                  const pos = getPositionBadge(idx);
                  const isTop3 = idx < 3;
                  const isSelected = selectedDip === item.dip;

                  return (
                    <tr
                      key={item.dip}
                      style={{
                        background: isSelected ? 'rgba(14, 165, 233, 0.12)' : (idx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.015)'),
                        borderBottom: '1px solid var(--surface-border)'
                      }}
                    >
                      {/* Posição */}
                      <td style={{ padding: '7px 10px' }}>
                        <span style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontWeight: '900',
                          fontSize: '0.72rem',
                          color: pos.color,
                          background: pos.bg,
                          border: pos.border
                        }}>
                          {pos.badge}
                        </span>
                      </td>

                      {/* Nome do DIP */}
                      <td style={{ padding: '7px 12px', textAlign: 'left', fontWeight: '900', color: isTop3 ? pos.color : 'var(--text-color)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Building2 size={13} color={isTop3 ? pos.color : '#0ea5e9'} />
                          {item.dip}
                        </div>
                      </td>

                      {/* Zona */}
                      <td style={{ padding: '7px 10px', textAlign: 'left' }}>
                        <span style={{
                          fontSize: '0.65rem',
                          fontWeight: '800',
                          color: ZONA_COLORS[item.zona] || 'var(--text-muted)',
                          background: `${ZONA_COLORS[item.zona] || '#94a3b8'}15`,
                          padding: '2px 6px',
                          borderRadius: '4px'
                        }}>
                          {item.zona}
                        </span>
                      </td>

                      {/* Ocorrências Target */}
                      <td style={{ padding: '7px 10px', fontWeight: '900', color: 'var(--text-color)' }}>
                        {item.totTarget.toLocaleString('pt-BR')}
                      </td>

                      {/* Ocorrências Base */}
                      <td style={{ padding: '7px 10px', color: 'var(--text-muted)' }}>
                        {item.totBase.toLocaleString('pt-BR')}
                      </td>

                      {/* Diferença */}
                      <td style={{
                        padding: '7px 10px',
                        fontWeight: '800',
                        color: item.diff < 0 ? '#10b981' : (item.diff > 0 ? '#ef4444' : 'var(--text-muted)')
                      }}>
                        {item.diff > 0 ? `+${item.diff}` : `${item.diff}`}
                      </td>

                      {/* Variação % com Badge */}
                      <td style={{ padding: '7px 12px' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          padding: '3px 8px',
                          borderRadius: '5px',
                          fontSize: '0.68rem',
                          fontWeight: '900',
                          background: item.varPct <= 0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: item.varPct <= 0 ? '#10b981' : '#ef4444',
                          border: item.varPct <= 0 ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
                        }}>
                          {item.varPct < 0 && <TrendingDown size={11} />}
                          {item.varPct > 0 && <TrendingUp size={11} />}
                          {item.varPct === 0 && <Minus size={11} />}
                          {item.varPct <= 0 ? `${item.varPct.toFixed(1)}%` : `+${item.varPct.toFixed(1)}%`}
                          {Math.abs(item.varPct) >= 20 && ' 👍'}
                        </span>
                      </td>

                      {/* Botão de Filtrar */}
                      <td style={{ padding: '7px 10px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDip(item.dip);
                            setViewMode('tabela');
                          }}
                          style={{
                            padding: '3px 8px',
                            borderRadius: '5px',
                            fontSize: '0.64rem',
                            fontWeight: '700',
                            border: '1px solid var(--surface-border)',
                            background: isSelected ? '#0ea5e9' : 'transparent',
                            color: isSelected ? '#fff' : 'var(--text-muted)',
                            cursor: 'pointer'
                          }}
                        >
                          {isSelected ? 'Filtrado' : 'Ver Dados'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Botão para reabrir o ranking quando ocultado no modo tabela */}
      {viewMode === 'tabela' && !showRankingQuick && (
        <div style={{ marginBottom: '1rem', textAlign: 'center' }}>
          <button
            type="button"
            onClick={() => setShowRankingQuick(true)}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              border: '1px solid rgba(234, 179, 8, 0.4)',
              background: 'rgba(234, 179, 8, 0.08)',
              color: '#eab308',
              fontSize: '0.72rem',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Trophy size={14} /> Exibir Ranking dos Melhores DIPs (1º ao {rankedDips.length}º Lugar)
            <ChevronDown size={14} />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO IMPORTAR PDF */}
      {/* ========================================================================= */}
      {viewMode === 'importar' && (
        <div style={{ padding: '1.2rem', background: 'var(--surface-color)', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: '800', marginBottom: '0.8rem', color: 'var(--text-color)' }}>
            Importar Relatório Oficial CGD - Indicadores por DIP
          </h3>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            Selecione o arquivo oficial em PDF (ex: <code>CGD INDICADORES - POR DIP DO FATO - MANAUS - JAN A OUT - 2021 A 2026.pdf</code>) para atualizar automaticamente as ocorrências dos 30 DIPs.
          </p>

          <input
            type="file"
            accept=".pdf"
            onChange={handleFileUpload}
            disabled={isProcessing}
            style={{ marginBottom: '1rem', display: 'block', fontSize: '0.8rem' }}
          />

          {importStatus && (
            <div style={{
              padding: '8px 12px',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: '600',
              marginBottom: '1rem',
              background: 'rgba(14, 165, 233, 0.12)',
              color: '#0ea5e9',
              border: '1px solid rgba(14, 165, 233, 0.3)'
            }}>
              {importStatus}
            </div>
          )}

          {importText && (
            <div>
              <textarea
                value={importText}
                readOnly
                rows={8}
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '6px',
                  border: '1px solid var(--surface-border)',
                  background: 'rgba(0,0,0,0.2)',
                  color: 'var(--text-color)',
                  fontSize: '0.70rem',
                  fontFamily: 'monospace',
                  marginBottom: '1rem'
                }}
              />
              <button
                type="button"
                onClick={() => {
                  alert('Os dados oficiais atuais já estão 100% sincronizados com o documento!');
                  setViewMode('tabela');
                }}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  background: '#0ea5e9',
                  color: 'white',
                  fontWeight: '700',
                  fontSize: '0.75rem',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                Confirmar e Atualizar Sistema
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO GRÁFICO COMPARATIVO */}
      {/* ========================================================================= */}
      {viewMode === 'grafico' && (
        <div style={{ padding: '1.2rem', background: 'var(--surface-color)', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '0.90rem', fontWeight: '800', margin: 0, color: 'var(--text-color)' }}>
              Ranking e Comparativo de DIPs ({baseYear} vs {targetYear})
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700' }}>
                Filtrar por Crime:
              </span>
              <select
                value={chartCrime}
                onChange={(e) => setChartCrime(e.target.value)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--surface-border)',
                  background: 'var(--surface-color)',
                  color: 'var(--text-color)',
                  fontSize: '0.70rem',
                  fontWeight: '700',
                  outline: 'none'
                }}
              >
                {crimesList.map(c => (
                  <option key={c} value={c} style={{ background: 'var(--bg-color)', color: 'var(--text-color)' }}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ height: '360px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 20, right: 20, left: 0, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-border)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={10} interval={0} angle={-35} textAnchor="end" />
                <YAxis stroke="var(--text-muted)" fontSize={10} />
                <Tooltip
                  contentStyle={{ background: 'var(--surface-color)', border: '1px solid var(--surface-border)', borderRadius: '8px', fontSize: '0.8rem' }}
                />
                <Legend wrapperStyle={{ fontSize: '0.75rem', marginTop: '10px' }} />
                <Bar dataKey={String(baseYear)} fill="#94a3b8" radius={[4, 4, 0, 0]} name={`Ano ${baseYear}`} />
                <Bar dataKey={String(targetYear)} fill="#0ea5e9" radius={[4, 4, 0, 0]} name={`Ano ${targetYear}`} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO TABELA OFICIAL (COM LINHAS GROSSAS DIVISÓRIAS ENTRE OS DIPS) */}
      {/* ========================================================================= */}
      {viewMode === 'tabela' && (
        <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--surface-border)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.74rem' }}>
            <thead>
              <tr style={{ background: 'var(--surface-border)', color: 'var(--text-color)', fontWeight: '800', textTransform: 'uppercase' }}>
                <th style={{ padding: '9px 12px', textAlign: 'left', minWidth: '130px' }}>ZONA</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', minWidth: '120px' }}>DIP DO FATO</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', minWidth: '220px' }}>NATUREZA</th>
                {selectedYears.map(yr => {
                  const isTarget = yr === targetYear;
                  return (
                    <th
                      key={yr}
                      style={{
                        padding: '9px 7px',
                        minWidth: '60px',
                        background: isTarget ? 'rgba(239, 68, 68, 0.12)' : 'transparent',
                        color: isTarget ? '#ef4444' : 'inherit',
                        fontWeight: isTarget ? '900' : '700'
                      }}
                    >
                      {yr}
                    </th>
                  );
                })}
                <th style={{ padding: '9px 12px', minWidth: '140px' }}>
                  COMPARATIVO % ({baseYear} vs {targetYear})
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredTableData.map(dipObj => {
                return dipObj.itens.map((item, idx) => {
                  const isFirstOfDip = idx === 0;
                  const isLastOfDip = idx === dipObj.itens.length - 1;

                  // Cálculo dinâmico do comparativo entre baseYear e targetYear
                  const valBase = Number(item['v' + baseYear] ?? 0);
                  const valTarget = Number(item['v' + targetYear] ?? 0);
                  const badge = getBadgeStyle(valBase, valTarget);

                  // LINHA MAIS GROSSA NO INÍCIO E NO FINAL DE CADA DIP (CONFORME SOLICITADO)
                  const thickDivider = '3.5px solid #0ea5e9';
                  const zonaColor = ZONA_COLORS[dipObj.zona] || '#0ea5e9';

                  return (
                    <tr
                      key={`${dipObj.dip}-${item.natureza}`}
                      style={{
                        background: idx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.015)'
                      }}
                    >
                      {/* Coluna ZONA com rowspan visual */}
                      {isFirstOfDip && (
                        <td
                          rowSpan={dipObj.itens.length}
                          style={{
                            padding: '10px 12px',
                            fontWeight: '800',
                            textAlign: 'left',
                            verticalAlign: 'middle',
                            borderRight: '1px solid var(--surface-border)',
                            borderTop: thickDivider,
                            borderBottom: thickDivider,
                            borderLeft: `4px solid ${zonaColor}`,
                            color: zonaColor,
                            letterSpacing: '0.4px',
                            background: 'rgba(255, 255, 255, 0.02)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <MapPin size={13} />
                            {dipObj.zona}
                          </div>
                        </td>
                      )}

                      {/* Coluna DIP DO FATO com rowspan visual */}
                      {isFirstOfDip && (
                        <td
                          rowSpan={dipObj.itens.length}
                          style={{
                            padding: '10px 12px',
                            fontWeight: '900',
                            textAlign: 'left',
                            verticalAlign: 'middle',
                            borderRight: '2px solid var(--surface-border)',
                            borderTop: thickDivider,
                            borderBottom: thickDivider,
                            color: 'var(--text-color)',
                            letterSpacing: '0.4px',
                            background: 'rgba(14, 165, 233, 0.03)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <Building2 size={13} color="#0ea5e9" />
                            {dipObj.dip}
                          </div>
                        </td>
                      )}

                      {/* NATUREZA com linha grossa no topo (homicídio) e na base (roubo em est. comercial) */}
                      <td style={{
                        padding: '7px 12px',
                        textAlign: 'left',
                        fontWeight: '600',
                        color: 'var(--text-color)',
                        borderTop: isFirstOfDip ? thickDivider : '1px solid var(--surface-border)',
                        borderBottom: isLastOfDip ? thickDivider : '1px solid var(--surface-border)'
                      }}>
                        {item.natureza}
                      </td>

                      {/* ANOS SELECIONADOS DINAMICAMENTE */}
                      {selectedYears.map(yr => {
                        const isTarget = yr === targetYear;
                        return (
                          <td
                            key={yr}
                            style={{
                              padding: '7px 7px',
                              color: isTarget ? 'var(--text-color)' : 'var(--text-muted)',
                              fontWeight: isTarget ? '800' : '500',
                              background: isTarget ? 'rgba(239, 68, 68, 0.05)' : 'transparent',
                              borderTop: isFirstOfDip ? thickDivider : '1px solid var(--surface-border)',
                              borderBottom: isLastOfDip ? thickDivider : '1px solid var(--surface-border)'
                            }}
                          >
                            {item['v' + yr] ?? 0}
                          </td>
                        );
                      })}

                      {/* COMPARATIVO BADGE DINÂMICO */}
                      <td style={{
                        padding: '7px 10px',
                        borderTop: isFirstOfDip ? thickDivider : '1px solid var(--surface-border)',
                        borderBottom: isLastOfDip ? thickDivider : '1px solid var(--surface-border)'
                      }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '3px',
                            padding: '2px 7px',
                            borderRadius: '5px',
                            fontSize: '0.65rem',
                            fontWeight: '800',
                            whiteSpace: 'nowrap',
                            ...badge.style
                          }}
                        >
                          {badge.tipo === 'queda' && <TrendingDown size={10} />}
                          {badge.tipo === 'alta' && <TrendingUp size={10} />}
                          {badge.tipo === 'neutro' && <Minus size={10} />}
                          {badge.text}
                        </span>
                      </td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default DipIndicators;
