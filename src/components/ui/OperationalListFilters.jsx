import { Search, SlidersHorizontal, X } from 'lucide-react';

export function OperationalListFilters({ search, onSearch, filters = [], onClear }) {
  const hasFilters = Boolean(search) || filters.some((filter) => filter.value !== filter.defaultValue);
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
      <label className="relative min-w-[220px] flex-1">
        <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          className="field pl-10"
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Search records…"
          aria-label="Search records"
        />
      </label>
      {filters.map((filter) => (
        <label className="flex min-w-[170px] items-center gap-2" key={filter.label}>
          <SlidersHorizontal size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
          <select
            className="field"
            value={filter.value}
            onChange={(event) => filter.onChange(event.target.value)}
            aria-label={filter.label}
          >
            <option value={filter.defaultValue}>{filter.defaultValue}</option>
            {filter.options.filter((option) => option !== filter.defaultValue).map((option) => (
              <option value={option} key={option}>{option}</option>
            ))}
          </select>
        </label>
      ))}
      {onClear && hasFilters && (
        <button type="button" className="btn-secondary px-3 py-2 text-sm" onClick={onClear}>
          <X size={15} aria-hidden="true" />
          Clear
        </button>
      )}
    </div>
  );
}
