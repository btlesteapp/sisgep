import React from 'react';
import { Calendar } from 'lucide-react';

export const ALL_YEARS = [2021, 2022, 2023, 2024, 2025, 2026];
export const ALL_MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

export const formatYearRange = (years) => {
  if (!years || years.length === 0) return '';
  if (years.length === 1) return `Ano ${years[0]}`;
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);
  if (minYear === maxYear) return `${minYear}`;
  return years.length >= 3 ? `${minYear} a ${maxYear}` : `${minYear} vs ${maxYear}`;
};

export const MultiYearFilterBar = ({
  years = ALL_YEARS,
  selectedYears = [2021, 2022, 2023, 2024, 2025, 2026],
  onChange,
  activeColor = '#ef4444',
  title = "FILTRO DE ANOS (INDICADORES POR ZONA)"
}) => {
  const isAll = selectedYears.length === years.length;
  const isLast2 = selectedYears.length === 2 && selectedYears.includes(2025) && selectedYears.includes(2026);
  const isLast3 = selectedYears.length === 3 && selectedYears.includes(2024) && selectedYears.includes(2025) && selectedYears.includes(2026);
  const is2021vs2026 = selectedYears.length === 2 && selectedYears.includes(2021) && selectedYears.includes(2026);

  const toggleYear = (yr) => {
    if (selectedYears.includes(yr)) {
      if (selectedYears.length === 1) return; // manter ao menos 1 ano selecionado
      onChange(selectedYears.filter(y => y !== yr));
    } else {
      onChange([...selectedYears, yr].sort((a, b) => a - b));
    }
  };

  const getPeriodLabel = () => {
    if (isAll) return 'Todos os Anos (2021 a 2026)';
    if (selectedYears.length === 1) return `Ano ${selectedYears[0]}`;
    return formatYearRange(selectedYears);
  };

  return (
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
          <Calendar size={14} color={activeColor} />
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-color)', textTransform: 'uppercase' }}>
            {title}:
          </span>
          <span style={{
            fontSize: '0.68rem',
            fontWeight: '700',
            color: activeColor,
            background: `${activeColor}18`,
            padding: '2px 8px',
            borderRadius: '6px'
          }}>
            {getPeriodLabel()}
          </span>
        </div>

        {/* Atalhos Rápidos de Ano */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => onChange([...years])}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: isAll ? activeColor : 'transparent',
              color: isAll ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => onChange([2025, 2026])}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: isLast2 ? activeColor : 'transparent',
              color: isLast2 ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            2025 e 2026
          </button>
          <button
            type="button"
            onClick={() => onChange([2024, 2025, 2026])}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: isLast3 ? activeColor : 'transparent',
              color: isLast3 ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            2024 a 2026
          </button>
          <button
            type="button"
            onClick={() => onChange([2021, 2026])}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: is2021vs2026 ? activeColor : 'transparent',
              color: is2021vs2026 ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            2021 vs 2026
          </button>
        </div>
      </div>

      {/* Pílulas de Cada Ano (Seleção Múltipla) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {years.map((y) => {
          const isSelected = selectedYears.includes(y);
          return (
            <button
              key={y}
              type="button"
              onClick={() => toggleYear(y)}
              style={{
                flex: '1 0 calc(16.66% - 6px)',
                minWidth: '55px',
                padding: '6px 8px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: isSelected ? '800' : '600',
                border: isSelected ? `1.5px solid ${activeColor}` : '1px solid var(--surface-border)',
                background: isSelected ? `${activeColor}18` : 'rgba(255, 255, 255, 0.02)',
                color: isSelected ? activeColor : 'var(--text-muted)',
                cursor: 'pointer',
                textAlign: 'center',
                transition: 'all 0.15s ease'
              }}
            >
              {isSelected ? `✓ ${y}` : y}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const MonthFilterBar = ({
  months = ALL_MONTHS,
  selectedMonths = [0, 1, 2, 3, 4, 5, 6, 7, 8],
  onChange,
  activeColor = '#ef4444',
  title = "FILTRO DE MESES (CRIMINALIDADE)"
}) => {
  const isAll = selectedMonths.length === months.length;
  const isJanASet = selectedMonths.length === 9 && selectedMonths.every((m, idx) => m === idx);
  const isJanAOut = selectedMonths.length === 10 && selectedMonths.every((m, idx) => m === idx);
  const isSem1 = selectedMonths.length === 6 && selectedMonths.every((m, idx) => m === idx);
  const isSem2 = selectedMonths.length === 6 && selectedMonths.every((m, idx) => m === idx + 6);

  const toggleMonth = (mIdx) => {
    if (selectedMonths.includes(mIdx)) {
      if (selectedMonths.length === 1) return; // manter ao menos 1 mês
      onChange(selectedMonths.filter(m => m !== mIdx));
    } else {
      onChange([...selectedMonths, mIdx].sort((a, b) => a - b));
    }
  };

  const getPeriodLabel = () => {
    if (isAll) return 'Todos os Meses (Jan a Dez)';
    if (isJanAOut) return 'Jan a Out (10 Meses)';
    if (isJanASet) return 'Jan a Set (9 Meses)';
    if (isSem1) return '1º Semestre (Jan a Jun)';
    if (isSem2) return '2º Semestre (Jul a Dez)';
    if (selectedMonths.length === 1) return months[selectedMonths[0]];
    const sorted = [...selectedMonths].sort((a, b) => a - b);
    const minM = months[sorted[0]];
    const maxM = months[sorted[sorted.length - 1]];
    return `${minM} a ${maxM} (${selectedMonths.length} Meses)`;
  };

  return (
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
          <Calendar size={14} color={activeColor} />
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-color)', textTransform: 'uppercase' }}>
            {title}:
          </span>
          <span style={{
            fontSize: '0.68rem',
            fontWeight: '700',
            color: activeColor,
            background: `${activeColor}18`,
            padding: '2px 8px',
            borderRadius: '6px'
          }}>
            {getPeriodLabel()}
          </span>
        </div>

        {/* Atalhos Rápidos de Meses */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => onChange(months.map((_, i) => i))}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: isAll ? activeColor : 'transparent',
              color: isAll ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => onChange([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: isJanAOut ? activeColor : 'transparent',
              color: isJanAOut ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            Jan a Out
          </button>
          <button
            type="button"
            onClick={() => onChange([0, 1, 2, 3, 4, 5, 6, 7, 8])}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: isJanASet ? activeColor : 'transparent',
              color: isJanASet ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            Jan a Set
          </button>
          <button
            type="button"
            onClick={() => onChange([0, 1, 2, 3, 4, 5])}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: isSem1 ? activeColor : 'transparent',
              color: isSem1 ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            1º Sem
          </button>
          <button
            type="button"
            onClick={() => onChange([6, 7, 8, 9, 10, 11])}
            style={{
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '0.65rem',
              fontWeight: '700',
              border: '1px solid var(--surface-border)',
              background: isSem2 ? activeColor : 'transparent',
              color: isSem2 ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            2º Sem
          </button>
        </div>
      </div>

      {/* Pílulas de Cada Mês (Seleção Múltipla) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
        {months.map((m, idx) => {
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
                fontSize: '0.7rem',
                fontWeight: isSelected ? '800' : '600',
                border: isSelected ? `1px solid ${activeColor}` : '1px solid var(--surface-border)',
                background: isSelected ? activeColor : 'rgba(255, 255, 255, 0.02)',
                color: isSelected ? '#ffffff' : 'var(--text-muted)',
                cursor: 'pointer',
                textAlign: 'center',
                transition: 'all 0.15s ease'
              }}
            >
              {m}
            </button>
          );
        })}
      </div>
    </div>
  );
};
