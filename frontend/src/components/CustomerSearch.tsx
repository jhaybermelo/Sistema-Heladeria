import { useState } from 'react';
import { Search, UserPlus, UserRound, X } from 'lucide-react';
import { searchCustomers, type CustomerListItem } from '../api/customers';
import { CustomerFormModal } from './CustomerFormModal';

/** Buscador de cliente con opción de crearlo (Punto de Venta y Pedidos). */
export function CustomerSearch({
  selected, onSelect,
}: {
  selected: Pick<CustomerListItem, 'full_name' | 'document_id'> | null;
  onSelect: (c: CustomerListItem | null) => void;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<CustomerListItem[]>([]);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const handleSearch = async (val: string) => {
    setQ(val);
    if (val.length < 1) { setResults([]); setOpen(false); return; }
    const items = await searchCustomers(val);
    setResults(items);
    setOpen(true);
  };

  if (selected) {
    return (
      <div>
        <p className="text-xs font-medium text-gray-500 mb-1 flex items-center gap-1">
          <UserRound size={11} /> Cliente asociado
        </p>
        <div className="flex items-center gap-2 bg-brand-50 border border-brand-200 rounded-lg px-3 py-2 text-sm">
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-brand-900 truncate">{selected.full_name}</p>
            {selected.document_id && (
              <p className="text-brand-600 text-xs">CC {selected.document_id}</p>
            )}
          </div>
          <button onClick={() => onSelect(null)} className="text-brand-400 hover:text-red-500 transition-colors flex-shrink-0" title="Quitar cliente">
            <X size={15} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-medium text-gray-500 flex items-center gap-1">
          <UserRound size={11} /> Cliente (opcional)
        </p>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="text-xs font-medium text-brand-700 hover:text-brand-900 flex items-center gap-1"
        >
          <UserPlus size={13} /> Nuevo cliente
        </button>
      </div>
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          value={q}
          onChange={e => handleSearch(e.target.value)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Cédula, nombre o teléfono…"
          className="w-full border border-gray-300 rounded-lg pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
      </div>
      {open && results.length > 0 && (
        <div className="absolute z-20 top-full mt-1 left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {results.map(c => (
            <button
              key={c.id}
              className="w-full text-left px-3 py-2.5 hover:bg-brand-50 transition-colors border-b border-gray-50 last:border-0"
              onMouseDown={() => { onSelect(c); setQ(''); setOpen(false); }}
            >
              <p className="text-sm font-medium text-gray-900">{c.full_name}</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {c.document_id ? `CC ${c.document_id}` : ''}
                {c.document_id && c.phone ? ' · ' : ''}
                {c.phone ?? ''}
              </p>
            </button>
          ))}
        </div>
      )}
      {open && q.length > 0 && results.length === 0 && (
        <div className="absolute z-20 top-full mt-1 left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2.5 text-xs text-gray-400">
          <span>No se encontraron clientes con ese dato. </span>
          <button type="button" className="text-brand-700 font-medium underline" onMouseDown={() => { setOpen(false); setCreating(true); }}>
            Crear "{q}"
          </button>
        </div>
      )}
      {creating && (
        <CustomerFormModal
          existing={null}
          initialName={/^\d+$/.test(q) ? '' : q}
          onClose={() => setCreating(false)}
          onSaved={c => { onSelect(c); setQ(''); setResults([]); }}
        />
      )}
    </div>
  );
}
