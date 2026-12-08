import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { QRCodeSVG } from 'qrcode.react';
import { clsx } from 'clsx';
import { Pencil, Printer } from 'lucide-react';
import { getOrders, payOrder, cancelOrder, setOrderCustomer, type Order } from '../api/orders';
import { Button } from '../components/ui/Button';
import { EditOrderModal } from '../components/EditOrderModal';
import { CustomerSearch } from '../components/CustomerSearch';

type Tab = 'pending' | 'paid' | 'cancelled' | 'qr';
const TABS: { key: Tab; label: string }[] = [
  { key: 'pending', label: 'Pendientes' },
  { key: 'paid', label: 'Cobrados' },
  { key: 'cancelled', label: 'Cancelados' },
  { key: 'qr', label: 'Códigos QR' },
];
const METHODS: Record<string, string> = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' };

const money = (v: string | number) => `$${Number(v).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
const time = (iso: string) => new Date(iso.endsWith('Z') ? iso : iso + 'Z').toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    o.frequency.value = 880;
    o.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.25);
  } catch { /* el navegador puede bloquear audio sin interacción previa */ }
}

function OrderCard({ order }: { order: Order }) {
  const qc = useQueryClient();
  const [method, setMethod] = useState('cash');
  const [editing, setEditing] = useState(false);
  const done = () => {
    qc.invalidateQueries({ queryKey: ['orders'] });
    qc.invalidateQueries({ queryKey: ['orders-pending-count'] });
  };
  const errMsg = (e: unknown) => {
    const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
    toast.error(typeof d === 'string' ? d : 'Error');
  };
  const pay = useMutation({ mutationFn: () => payOrder(order.id, method), onSuccess: () => { toast.success(`Mesa ${order.table_number} cobrada`); done(); }, onError: errMsg });
  const assign = useMutation({ mutationFn: (customerId: number | null) => setOrderCustomer(order.id, customerId), onSuccess: done, onError: errMsg });
  const cancel = useMutation({ mutationFn: () => cancelOrder(order.id), onSuccess: () => { toast.success('Pedido cancelado'); done(); }, onError: errMsg });

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-col">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-xs text-gray-400 uppercase tracking-wide">Mesa</p>
          <p className="text-3xl font-bold text-brand-900 leading-none">{order.table_number}</p>
        </div>
        <div className="text-right text-xs text-gray-400">
          <p>Pedido #{order.id}</p>
          <p>{time(order.created_at)}</p>
        </div>
      </div>
      {order.customer && order.status !== 'pending' && (
        <p className="text-sm font-medium text-gray-800 mb-2">👤 {order.customer.full_name}</p>
      )}
      <ul className="text-sm text-gray-700 space-y-1 flex-1">
        {order.items.map(i => (
          <li key={i.id} className="flex justify-between gap-2">
            <span><b>{i.quantity}×</b> {i.product_name}</span>
            <span className="text-gray-500">{money(Number(i.unit_price) * i.quantity)}</span>
          </li>
        ))}
        {Number(order.extra_amount) > 0 && (
          <li className="flex justify-between gap-2">
            <span>➕ {order.extra_note || 'Valor adicional'}</span>
            <span className="text-gray-500">{money(order.extra_amount)}</span>
          </li>
        )}
      </ul>
      {order.notes && <p className="mt-3 text-sm bg-yellow-50 text-yellow-800 rounded-lg px-3 py-2">📝 {order.notes}</p>}
      <div className="flex justify-between font-bold mt-3 pt-3 border-t border-gray-100">
        <span>Total</span><span>{money(order.total)}</span>
      </div>
      {order.status === 'pending' && (
        <div className="mt-3 space-y-2">
          <CustomerSearch selected={order.customer} onSelect={c => assign.mutate(c?.id ?? null)} />
          {order.customer && (order.customer.phone || order.customer.address) && (
            <p className="text-xs text-gray-500">{[order.customer.phone, order.customer.address].filter(Boolean).join(' · ')}</p>
          )}
          <Button variant="secondary" className="w-full justify-center" onClick={() => setEditing(true)}>
            <Pencil size={14} /> Agregar producto o valor
          </Button>
          <select value={method} onChange={e => setMethod(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
            {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <div className="flex gap-2">
            <Button className="flex-1" loading={pay.isPending} disabled={assign.isPending} onClick={() => pay.mutate()}>Cobrar</Button>
            <Button variant="secondary" loading={cancel.isPending} onClick={() => { if (confirm(`¿Cancelar el pedido de la mesa ${order.table_number}?`)) cancel.mutate(); }}>Cancelar</Button>
          </div>
        </div>
      )}
      {editing && <EditOrderModal order={order} onClose={() => setEditing(false)} onSaved={done} />}
    </div>
  );
}

function QrTab() {
  const [tables, setTables] = useState(10);
  const base = window.location.origin;
  return (
    <div>
      <div className="flex items-center gap-3 mb-4 print:hidden">
        <label className="text-sm text-gray-700">Número de mesas</label>
        <input type="number" min={1} max={100} value={tables} onChange={e => setTables(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} className="w-24 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
        <Button variant="secondary" onClick={() => window.print()}><Printer size={16} /> Imprimir</Button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {Array.from({ length: tables }, (_, i) => i + 1).map(n => (
          <div key={n} className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col items-center break-inside-avoid">
            <p className="text-lg font-bold mb-2">Mesa {n}</p>
            <QRCodeSVG value={`${base}/pedir?mesa=${n}`} size={140} />
            <p className="text-xs text-gray-400 mt-2">Escanea para pedir</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Orders() {
  const [tab, setTab] = useState<Tab>('pending');
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['orders', tab],
    queryFn: () => getOrders(tab),
    enabled: tab !== 'qr',
    refetchInterval: tab === 'pending' ? 8000 : false,
  });

  // Aviso sonoro cuando llega un pedido nuevo
  const seen = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (tab !== 'pending') return;
    const ids = new Set(orders.map(o => o.id));
    if (seen.current && orders.some(o => !seen.current!.has(o.id))) {
      beep();
      toast('🔔 Nuevo pedido');
    }
    seen.current = ids;
  }, [orders, tab]);

  return (
    <div className="p-4 lg:p-8">
      <h2 className="text-2xl font-bold text-gray-900 mb-4 print:hidden">Pedidos</h2>
      <div className="flex gap-2 mb-6 overflow-x-auto print:hidden">
        {TABS.map(t => (
          <button key={t.key} onClick={() => { setTab(t.key); seen.current = null; }}
            className={clsx('px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap', tab === t.key ? 'bg-brand-900 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50')}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'qr' ? <QrTab /> : isLoading ? (
        <p className="text-gray-500">Cargando…</p>
      ) : orders.length === 0 ? (
        <p className="text-gray-500 text-center py-16">{tab === 'pending' ? 'No hay pedidos pendientes.' : 'Sin pedidos.'}</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {orders.map(o => <OrderCard key={o.id} order={o} />)}
        </div>
      )}
    </div>
  );
}
