import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { editOrder, getPublicMenu, type Order } from '../api/orders';
import { Button } from './ui/Button';

interface Line {
  product_id: number;
  name: string;
  price: number;
  quantity: number;
}

const money = (v: number) => `$${v.toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500';

export function EditOrderModal({ order, onClose, onSaved }: { order: Order; onClose: () => void; onSaved: () => void }) {
  const [lines, setLines] = useState<Line[]>(() =>
    order.items.map(i => ({ product_id: i.product_id, name: i.product_name, price: Number(i.unit_price), quantity: i.quantity })),
  );
  const [extra, setExtra] = useState(Number(order.extra_amount) > 0 ? String(Math.round(Number(order.extra_amount))) : '');
  const [note, setNote] = useState(order.extra_note ?? '');
  const { data: menu } = useQuery({ queryKey: ['public-menu'], queryFn: getPublicMenu });

  const total = lines.reduce((sum, l) => sum + l.price * l.quantity, Number(extra));

  const setQuantity = (id: number, quantity: number) =>
    setLines(ls => ls.map(l => (l.product_id === id ? { ...l, quantity: Math.max(1, Math.min(99, quantity)) } : l)));

  const addProduct = (id: number) => {
    const product = menu?.products.find(p => p.id === id);
    if (!product) return;
    setLines(ls =>
      ls.some(l => l.product_id === id)
        ? ls.map(l => (l.product_id === id ? { ...l, quantity: Math.min(99, l.quantity + 1) } : l))
        : [...ls, { product_id: id, name: product.name, price: Number(product.price), quantity: 1 }],
    );
  };

  const save = useMutation({
    mutationFn: () =>
      editOrder(order.id, {
        items: lines.map(l => ({ product_id: l.product_id, quantity: l.quantity })),
        extra_amount: Number(extra),
        extra_note: note.trim(),
      }),
    onSuccess: () => { toast.success('Pedido actualizado'); onSaved(); onClose(); },
    onError: (e: unknown) => {
      const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      toast.error(typeof d === 'string' ? d : 'Error al guardar');
    },
  });

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">Pedido #{order.id} · Mesa {order.table_number}</h3>
          <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <ul className="space-y-2">
            {lines.map(l => (
              <li key={l.product_id} className="flex items-center gap-2 text-sm">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-800 truncate">{l.name}</p>
                  <p className="text-xs text-gray-400">{money(l.price)} c/u</p>
                </div>
                <button aria-label="Quitar uno" onClick={() => setQuantity(l.product_id, l.quantity - 1)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-gray-50"><Minus size={14} /></button>
                <span className="w-6 text-center font-bold">{l.quantity}</span>
                <button aria-label="Agregar uno" onClick={() => setQuantity(l.product_id, l.quantity + 1)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-gray-50"><Plus size={14} /></button>
                <button
                  aria-label={`Eliminar ${l.name}`}
                  disabled={lines.length === 1}
                  onClick={() => setLines(ls => ls.filter(x => x.product_id !== l.product_id))}
                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-30"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>

          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">Agregar producto</label>
            <select value="" onChange={e => addProduct(Number(e.target.value))} className={inputCls}>
              <option value="">Selecciona un producto…</option>
              {menu?.products.map(p => (
                <option key={p.id} value={p.id} disabled={!p.available}>
                  {p.name} — {money(Number(p.price))}{p.available ? '' : ' (agotado)'}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-2">
              <label className="text-xs font-medium text-gray-600 block mb-1">Valor adicional</label>
              <input inputMode="numeric" className={inputCls} value={extra} placeholder="0" onChange={e => setExtra(e.target.value.replace(/\D/g, '').slice(0, 7))} />
            </div>
            <div className="col-span-3">
              <label className="text-xs font-medium text-gray-600 block mb-1">Motivo</label>
              <input className={inputCls} maxLength={100} value={note} placeholder="Ej: doble porción de papas" onChange={e => setNote(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-gray-100 space-y-3">
          <div className="flex justify-between font-bold text-lg">
            <span>Total</span><span>{money(total)}</span>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1 justify-center" onClick={onClose}>Volver</Button>
            <Button className="flex-1 justify-center" loading={save.isPending} onClick={() => save.mutate()}>Guardar</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
