import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, X } from 'lucide-react';
import { matchesSearchTerms, normalizeSearchText } from '@/lib/search';
import type { FilterOption } from '@/lib/selectFilters';

export type SearchableSelectValue = string | number;

export interface SearchableSelectOption<
  T extends SearchableSelectValue = SearchableSelectValue,
> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
  /**
   * Valor de cada filtro para esta opción, indexado por `SearchableSelectFilter.key`.
   * Sirve para filtrar y también para buscar por texto (se busca la etiqueta
   * del valor, p. ej. "Aprobada" aunque el código sea `aprobada`).
   */
  filterValues?: Record<string, string | null | undefined>;
}

/**
 * Filtro desplegable que aparece en el panel junto al buscador. El padre
 * calcula `options` a partir de sus datos y guarda `value` (y `onChange`).
 */
export interface SearchableSelectFilter {
  /** Clave que enlaza con `option.filterValues[key]`. */
  key: string;
  /** Etiqueta visible, p. ej. "Estado". */
  label: string;
  options: FilterOption[];
  /** Valor activo; cadena vacía significa "Todos". */
  value: string;
  onChange: (value: string) => void;
}

export interface SearchableSelectProps<
  T extends SearchableSelectValue = SearchableSelectValue,
> {
  options: SearchableSelectOption<T>[];
  value: T | '';
  onChange: (value: T | '') => void;
  /** Va al botón disparador; úsalo con <label htmlFor>. */
  id?: string;
  /** Nombre accesible cuando no hay un <label> asociado. */
  label?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  required?: boolean;
  /** Muestra un botón para volver a dejar el campo sin valor. */
  clearable?: boolean;
  /** Filtros opcionales (p. ej. estado y destino) que se combinan con la búsqueda. */
  filters?: SearchableSelectFilter[];
  className?: string;
}

interface PanelPosition {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

interface IndexedOption<T extends SearchableSelectValue> {
  option: SearchableSelectOption<T>;
  /** Texto normalizado donde se busca: etiqueta, pista y etiquetas de filtro. */
  haystack: string;
}

const PANEL_GAP = 4;
const VIEWPORT_MARGIN = 8;
const MIN_PANEL_WIDTH = 280;
const MIN_PANEL_WIDTH_WITH_FILTERS = 340;
const MAX_PANEL_HEIGHT = 360;
const MIN_PANEL_HEIGHT = 160;
const FLIP_THRESHOLD = 220;
/** Máximo de opciones renderizadas; con más, hay que escribir para acotar. */
const RENDER_LIMIT = 200;
const NO_FILTERS: SearchableSelectFilter[] = [];

function isSameValue(
  optionValue: SearchableSelectValue,
  value: SearchableSelectValue | ''
): boolean {
  return value !== '' && String(optionValue) === String(value);
}

/** Precalcula el texto de búsqueda de cada opción (con etiquetas de filtro). */
function indexOptions<T extends SearchableSelectValue>(
  options: SearchableSelectOption<T>[],
  filters: SearchableSelectFilter[]
): IndexedOption<T>[] {
  return options.map((option) => {
    const fields: Array<string | undefined> = [option.label, option.hint];
    for (const filter of filters) {
      const raw = option.filterValues?.[filter.key];
      if (!raw) continue;
      fields.push(filter.options.find((item) => item.value === raw)?.label ?? raw);
    }
    return { option, haystack: normalizeSearchText(fields.join(' ')) };
  });
}

/** Opciones que cumplen todos los filtros activos y el texto de búsqueda (AND). */
function matchOptions<T extends SearchableSelectValue>(
  indexed: IndexedOption<T>[],
  query: string,
  active: Array<Pick<SearchableSelectFilter, 'key' | 'value'>>
): SearchableSelectOption<T>[] {
  const matches: SearchableSelectOption<T>[] = [];
  for (const { option, haystack } of indexed) {
    const passesFilters = active.every(
      (filter) => String(option.filterValues?.[filter.key] ?? '') === filter.value
    );
    if (passesFilters && matchesSearchTerms(query, [haystack])) {
      matches.push(option);
    }
  }
  return matches;
}

function firstEnabledIndex<T extends SearchableSelectValue>(
  list: SearchableSelectOption<T>[]
): number {
  return list.findIndex((option) => !option.disabled);
}

/**
 * Select con búsqueda en cliente. Mismas clases visuales que `.form-select`.
 * El panel se renderiza en `document.body` con posición fija para que no lo
 * recorten los contenedores con `overflow: hidden`.
 */
export default function SearchableSelect<T extends SearchableSelectValue>({
  options,
  value,
  onChange,
  id,
  label,
  placeholder = 'Seleccione…',
  searchPlaceholder = 'Buscar…',
  emptyText = 'No hay resultados',
  disabled = false,
  required = false,
  clearable = false,
  filters = NO_FILTERS,
  className = '',
}: SearchableSelectProps<T>) {
  const autoId = useId();
  const listId = `${autoId}-listbox`;
  const optionPrefix = `${autoId}-option-`;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<PanelPosition | null>(null);

  const rootRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const isOpen = open && !disabled;
  const minPanelWidth =
    filters.length > 0 ? MIN_PANEL_WIDTH_WITH_FILTERS : MIN_PANEL_WIDTH;
  const selected = useMemo(
    () => options.find((option) => isSameValue(option.value, value)) ?? null,
    [options, value]
  );
  const activeFilters = useMemo(
    () => filters.filter((filter) => filter.value !== ''),
    [filters]
  );
  const indexed = useMemo(
    () => indexOptions(options, filters),
    [options, filters]
  );
  const results = useMemo(
    () => matchOptions(indexed, query, activeFilters),
    [indexed, query, activeFilters]
  );
  const visible = useMemo(
    () => results.slice(0, RENDER_LIMIT),
    [results]
  );
  const highlighted =
    activeIndex >= 0 && activeIndex < visible.length ? activeIndex : -1;
  const highlightedOption = highlighted >= 0 ? visible[highlighted] : null;

  const placePanel = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const flipUp = spaceBelow < FLIP_THRESHOLD && spaceAbove > spaceBelow;
    const width = Math.max(
      rect.width,
      Math.min(minPanelWidth, vw - 2 * VIEWPORT_MARGIN)
    );
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rect.left, vw - width - VIEWPORT_MARGIN)
    );
    const available = flipUp ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(
      MIN_PANEL_HEIGHT,
      Math.min(MAX_PANEL_HEIGHT, available)
    );
    setPosition(
      flipUp
        ? { left, width, maxHeight, bottom: vh - rect.top + PANEL_GAP }
        : { left, width, maxHeight, top: rect.bottom + PANEL_GAP }
    );
  }, [minPanelWidth]);

  const openList = () => {
    if (disabled) return;
    const selectedIndex = options.findIndex((option) =>
      isSameValue(option.value, value)
    );
    const initial =
      selectedIndex >= 0 && !options[selectedIndex].disabled
        ? selectedIndex
        : firstEnabledIndex(options);
    placePanel();
    setQuery('');
    setActiveIndex(initial);
    setOpen(true);
  };

  const closeList = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const choose = (option: SearchableSelectOption<T>) => {
    if (option.disabled) return;
    onChange(option.value);
    closeList(true);
  };

  const handleClear = () => {
    onChange('');
    triggerRef.current?.focus();
  };

  const handleQueryChange = (next: string) => {
    setQuery(next);
    setActiveIndex(
      firstEnabledIndex(
        matchOptions(indexed, next, activeFilters).slice(0, RENDER_LIMIT)
      )
    );
  };

  const applyFilterChange = (filter: SearchableSelectFilter, next: string) => {
    filter.onChange(next);
    const nextActive = filters
      .map((item) => ({
        key: item.key,
        value: item.key === filter.key ? next : item.value,
      }))
      .filter((item) => item.value !== '');
    setActiveIndex(
      firstEnabledIndex(
        matchOptions(indexed, query, nextActive).slice(0, RENDER_LIMIT)
      )
    );
  };

  const clearFilters = () => {
    for (const filter of activeFilters) filter.onChange('');
    setActiveIndex(
      firstEnabledIndex(matchOptions(indexed, query, []).slice(0, RENDER_LIMIT))
    );
    searchRef.current?.focus();
  };

  const moveHighlight = (direction: 1 | -1) => {
    const count = visible.length;
    if (count === 0) return;
    let index = highlighted;
    for (let step = 0; step < count; step += 1) {
      index =
        index < 0
          ? direction === 1
            ? 0
            : count - 1
          : (index + direction + count) % count;
      if (!visible[index].disabled) {
        setActiveIndex(index);
        return;
      }
    }
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) openList();
    }
  };

  /**
   * Tab se deja nativo mientras el foco se mueve entre buscador, filtros y
   * botones del panel. Solo cierra cuando sale del panel por cualquier extremo.
   */
  const handleTab = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const focusables = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(
        'input, select, button:not(:disabled)'
      ) ?? []
    );
    const index = focusables.indexOf(document.activeElement as HTMLElement);
    const leavingPanel = event.shiftKey
      ? index <= 0
      : index === -1 || index === focusables.length - 1;
    if (!leavingPanel) return;
    event.preventDefault();
    closeList(true);
  };

  const handlePanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      handleTab(event);
      return;
    }
    if (event.key === 'Escape') {
      // Evita que un Modal contenedor también reciba el Escape.
      event.preventDefault();
      event.stopPropagation();
      closeList(true);
      return;
    }
    // Flechas y Enter gobiernan la lista solo desde el buscador; en los
    // filtros y botones se usa el comportamiento nativo del control.
    if (event.target !== searchRef.current) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveHighlight(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveHighlight(-1);
        break;
      case 'Enter':
        event.preventDefault();
        if (highlightedOption) choose(highlightedOption);
        break;
      default:
        break;
    }
  };

  // Foco al abrir: va al campo de búsqueda.
  useEffect(() => {
    if (isOpen) searchRef.current?.focus();
  }, [isOpen]);

  // Cierre al hacer clic fuera, y reposicionamiento al hacer scroll o resize.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onViewportChange = () => placePanel();
    document.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [isOpen, placePanel]);

  useEffect(() => {
    if (!isOpen || highlighted < 0) return;
    document
      .getElementById(`${optionPrefix}${highlighted}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, highlighted, optionPrefix]);

  const hasValue = selected !== null;
  const showClear = clearable && hasValue && !disabled;
  const isFiltered = activeFilters.length > 0;
  const isNarrowed = isFiltered || query.trim() !== '';
  const countText =
    results.length === 0 && !isFiltered
      ? emptyText
      : isNarrowed
        ? `${results.length} de ${options.length} resultados`
        : results.length === 1
          ? '1 resultado'
          : `${results.length} resultados`;

  return (
    <span
      ref={rootRef}
      className={`searchable-select${className ? ` ${className}` : ''}`}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className={`form-select searchable-select-trigger${showClear ? ' has-clear' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        aria-label={label}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => (isOpen ? closeList(true) : openList())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span
          className={`searchable-select-value${hasValue ? '' : ' is-placeholder'}`}
          title={selected ? selected.label : undefined}
        >
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="searchable-select-chevron"
        />
      </button>
      {showClear && (
        <button
          type="button"
          className="searchable-select-clear"
          aria-label="Limpiar selección"
          onClick={handleClear}
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
      {isOpen &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            className="searchable-select-panel"
            style={{
              left: position.left,
              width: position.width,
              maxHeight: position.maxHeight,
              top: position.top,
              bottom: position.bottom,
            }}
            onKeyDown={handlePanelKeyDown}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="searchable-select-search-wrap">
              <Search
                size={14}
                aria-hidden="true"
                className="searchable-select-search-icon"
              />
              <input
                ref={searchRef}
                type="search"
                className="form-input searchable-select-search"
                value={query}
                placeholder={searchPlaceholder}
                aria-label={label ? `Buscar: ${label}` : searchPlaceholder}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={
                  highlightedOption ? `${optionPrefix}${highlighted}` : undefined
                }
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => handleQueryChange(event.target.value)}
              />
            </div>
            {filters.length > 0 && (
              <div className="searchable-select-filters">
                {filters.map((filter) => (
                  <label key={filter.key} className="searchable-select-filter">
                    <span className="searchable-select-filter-name">
                      {filter.label}
                    </span>
                    <select
                      className="form-select searchable-select-filter-select"
                      aria-label={filter.label}
                      value={filter.value}
                      onChange={(event) =>
                        applyFilterChange(filter, event.target.value)
                      }
                    >
                      <option value="">Todos</option>
                      {filter.options.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {isFiltered && (
                  <button
                    type="button"
                    className="searchable-select-reset"
                    onClick={clearFilters}
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            )}
            <div
              className="searchable-select-count"
              role="status"
              aria-live="polite"
            >
              {countText}
            </div>
            <ul
              id={listId}
              role="listbox"
              aria-label={label}
              className="searchable-select-list"
              onMouseDown={(event) => event.preventDefault()}
            >
              {visible.map((option, index) => {
                const isHighlighted = index === highlighted;
                const isSelected =
                  selected !== null &&
                  String(selected.value) === String(option.value);
                const optionClass = [
                  'searchable-select-option',
                  isHighlighted && 'is-highlighted',
                  isSelected && 'is-selected',
                  option.disabled && 'is-disabled',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <li
                    key={String(option.value)}
                    id={`${optionPrefix}${index}`}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={option.disabled || undefined}
                    className={optionClass}
                    onMouseEnter={() => {
                      if (!option.disabled) setActiveIndex(index);
                    }}
                    onClick={() => choose(option)}
                  >
                    <span className="searchable-select-option-label">
                      {option.label}
                    </span>
                    {option.hint && (
                      <span className="searchable-select-option-hint">
                        {option.hint}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {isFiltered && results.length === 0 && (
              <div className="searchable-select-empty">
                <p>No hay resultados con estos filtros.</p>
                <button
                  type="button"
                  className="searchable-select-reset"
                  onClick={clearFilters}
                >
                  Limpiar filtros
                </button>
              </div>
            )}
            {results.length > RENDER_LIMIT && (
              <div className="searchable-select-notice">
                {`Mostrando ${RENDER_LIMIT} de ${results.length}. Escriba para acotar.`}
              </div>
            )}
          </div>,
          document.body
        )}
    </span>
  );
}
