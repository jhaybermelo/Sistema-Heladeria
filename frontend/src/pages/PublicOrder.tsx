import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ImageOff, Minus, Plus, ShoppingBag, X, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';
import { getPublicMenu, createPublicOrder, type PublicProduct } from '../api/orders';

const money = (v: number, symbol: string) =>
  `${symbol}${v.toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;

function ProductImage({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-gray-100 text-gray-300">
        <ImageOff size={28} />
      </div>
    );
  }
  // Foto completa (object-contain, sin recortar) sobre un fondo difuminado de la misma imagen.
  return (
    <div className="relative w-full h-full overflow-hidden bg-gray-100">
      <img src={src} alt="" aria-hidden loading="lazy" className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-60" />
      <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} className="relative w-full h-full object-contain" />
    </div>
  );
}

/** Fotos deslizables (scroll-snap): con el dedo, con flechas o tocando los puntos. */
function PhotoCarousel({ urls, name }: { urls: string[]; name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  if (urls.length <= 1) return <ProductImage src={urls[0] ?? null} name={name} />;

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const next = Math.max(0, Math.min(urls.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className="relative w-full h-full group">
      <div
        ref={ref}
        onScroll={e => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex w-full h-full overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {urls.map((u, i) => (
          <div key={u} className="w-full h-full flex-shrink-0 snap-center">
            <ProductImage src={u} name={`${name} (${i + 1})`} />
          </div>
        ))}
      </div>
      {index > 0 && (
        <button aria-label="Foto anterior" onClick={() => goTo(index - 1)}
          className="absolute left-1 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full p-1">
          <ChevronLeft size={16} />
        </button>
      )}
      {index < urls.length - 1 && (
        <button aria-label="Foto siguiente" onClick={() => goTo(index + 1)}
          className="absolute right-1 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full p-1">
          <ChevronRight size={16} />
        </button>
      )}
      <div className="absolute bottom-1.5 inset-x-0 flex justify-center gap-1.5">
        {urls.map((u, i) => (
          <button key={u} aria-label={`Ver foto ${i + 1}`} onClick={() => goTo(i)}
            className={clsx('h-1.5 rounded-full transition-all', i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/60')} />
        ))}
      </div>
    </div>
  );
}

export function PublicOrder() {
  const [params] = useSearchParams();
  const mesaParam = parseInt(params.get('mesa') ?? '', 10);
  const [mesaInput, setMesaInput] = useState('');
  const mesa = mesaParam > 0 ? mesaParam : parseInt(mesaInput, 10) > 0 ? parseInt(mesaInput, 10) : null;

  const [cart, setCart] = useState<Record<number, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState<string>('Todos');
  const [done, setDone] = useState<{ id: number; total: string } | null>(null);
  const [error, setError] = useState('');

  const { data: menu, isLoading, isError } = useQuery({ queryKey: ['public-menu'], queryFn: getPublicMenu, staleTime: 60_000 });
  const symbol = menu?.currency_symbol ?? '$';

  const categories = useMemo(() => {
    const names = new Set<string>();
    menu?.products.forEach(p => names.add(p.category_name ?? 'Otros'));
    return ['Todos', ...Array.from(names)];
  }, [menu]);

  const visible = useMemo(
    () => (menu?.products ?? []).filter(p => category === 'Todos' || (p.category_name ?? 'Otros') === category),
    [menu, category]
  );

  const byId = useMemo(() => new Map((menu?.products ?? []).map(p => [p.id, p])), [menu]);
  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ product: byId.get(Number(id)) as PublicProduct | undefined, qty }))
    .filter((l): l is { product: PublicProduct; qty: number } => !!l.product && l.qty > 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + Number(l.product.price) * l.qty, 0);

  const setQty = (id: number, qty: number) =>
    setCart(c => {
      const next = { ...c };
      if (qty <= 0) delete next[id];
      else next[id] = Math.min(qty, 20);
      return next;
    });

  const send = useMutation({
    mutationFn: () =>
      createPublicOrder({
        table_number: mesa as number,
        items: lines.map(l => ({ product_id: l.product.id, quantity: l.qty })),
        notes: notes.trim() || undefined,
      }),
    onSuccess: res => {
      setDone({ id: res.id, total: res.total });
      setCart({});
      setNotes('');
      setCartOpen(false);
      setError('');
    },
    onError: (e: unknown) => {
      const detail = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'No se pudo enviar el pedido. Intenta de nuevo.');
    },
  });

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin h-8 w-8 border-4 border-brand-900 border-t-transparent rounded-full" /></div>;
  }
  if (isError || !menu) {
    return <div className="min-h-screen flex items-center justify-center p-6 text-center text-gray-600">No pudimos cargar el menú. Recarga la página.</div>;
  }

  if (done) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-brand-50">
        <CheckCircle2 size={64} className="text-brand-600 mb-4" />
        <h1 className="text-2xl font-bold text-gray-900">¡Pedido enviado!</h1>
        <p className="text-gray-600 mt-2">Pedido #{done.id} · Mesa {mesa}</p>
        <p className="text-gray-900 font-semibold text-lg mt-1">Total {money(Number(done.total), symbol)}</p>
        <p className="text-gray-500 text-sm mt-3 max-w-xs">Ya lo recibimos. Pagas en caja cuando quieras.</p>
        <button onClick={() => setDone(null)} className="mt-8 bg-brand-900 text-white px-6 py-3 rounded-xl font-medium">
          Hacer otro pedido
        </button>
      </div>
    );
  }

  if (!mesa) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        {menu.logo_url && <img src={menu.logo_url} alt="" className="h-20 w-20 object-contain mb-4" />}
        <h1 className="text-xl font-bold text-gray-900">{menu.business_name}</h1>
        <p className="text-gray-600 mt-2">¿En qué mesa estás?</p>
        <input
          type="number" inputMode="numeric" min={1} max={999} value={mesaInput}
          onChange={e => setMesaInput(e.target.value)}
          placeholder="Número de mesa"
          className="mt-4 w-48 text-center text-2xl border border-gray-300 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <p className="text-xs text-gray-400 mt-3">Escribe el número y el menú aparecerá.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-28">
      <header className="bg-brand-900 text-white sticky top-0 z-20">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          {menu.logo_url && <img src={menu.logo_url} alt="" className="h-9 w-9 object-contain bg-white/10 rounded-lg p-0.5" />}
          <h1 className="font-bold flex-1 truncate">{menu.business_name}</h1>
          <span className="bg-white/15 rounded-full px-3 py-1 text-sm font-medium">Mesa {mesa}</span>
        </div>
        <div className="max-w-2xl mx-auto px-4 pb-3 flex gap-2 overflow-x-auto">
          {categories.map(c => (
            <button
              key={c} onClick={() => setCategory(c)}
              className={clsx('whitespace-nowrap px-4 py-1.5 rounded-full text-sm transition-colors',
                category === c ? 'bg-white text-brand-900 font-semibold' : 'bg-white/10 text-white')}
            >{c}</button>
          ))}
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 grid grid-cols-2 gap-3">
        {visible.length === 0 && <p className="col-span-2 text-center text-gray-500 py-12">No hay productos en esta categoría.</p>}
        {visible.map(p => {
          const qty = cart[p.id] ?? 0;
          return (
            <div key={p.id} className={clsx('bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 flex flex-col', !p.available && 'opacity-60')}>
              <div className="aspect-[4/3] w-full overflow-hidden relative">
                <PhotoCarousel urls={p.image_urls?.length ? p.image_urls : p.image_url ? [p.image_url] : []} name={p.name} />
                {!p.available && <span className="absolute top-2 left-2 bg-gray-900/80 text-white text-xs px-2 py-0.5 rounded-full">Agotado</span>}
              </div>
              <div className="p-3 flex flex-col flex-1">
                <h2 className="font-semibold text-gray-900 text-sm leading-tight">{p.name}</h2>
                {p.description && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{p.description}</p>}
                <p className="text-brand-800 font-bold mt-auto pt-2">{money(Number(p.price), symbol)}</p>
                <div className="mt-2">
                  {qty === 0 ? (
                    <button
                      disabled={!p.available} onClick={() => setQty(p.id, 1)}
                      className="w-full bg-brand-900 text-white rounded-xl py-2 text-sm font-medium disabled:bg-gray-300"
                    >Agregar</button>
                  ) : (
                    <div className="flex items-center justify-between bg-brand-50 rounded-xl">
                      <button aria-label="Quitar uno" onClick={() => setQty(p.id, qty - 1)} className="p-2.5 text-brand-900"><Minus size={18} /></button>
                      <span className="font-semibold">{qty}</span>
                      <button aria-label="Agregar uno" onClick={() => setQty(p.id, qty + 1)} className="p-2.5 text-brand-900"><Plus size={18} /></button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </main>

      {count > 0 && !cartOpen && (
        <div className="fixed bottom-0 inset-x-0 p-4 z-30">
          <button
            onClick={() => setCartOpen(true)}
            className="max-w-2xl mx-auto w-full bg-brand-900 text-white rounded-2xl px-5 py-4 flex items-center justify-between shadow-xl"
          >
            <span className="flex items-center gap-2 font-medium"><ShoppingBag size={20} /> Ver pedido ({count})</span>
            <span className="font-bold">{money(total, symbol)}</span>
          </button>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-black/50" onClick={() => setCartOpen(false)}>
          <div className="bg-white rounded-t-3xl max-h-[88vh] flex flex-col max-w-2xl w-full mx-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h2 className="font-bold text-lg">Tu pedido · Mesa {mesa}</h2>
              <button aria-label="Cerrar" onClick={() => setCartOpen(false)} className="p-1 text-gray-500"><X size={22} /></button>
            </div>
            <div className="overflow-y-auto p-4 space-y-3">
              {lines.map(({ product: p, qty }) => (
                <div key={p.id} className="flex items-center gap-3">
                  <div className="h-14 w-14 rounded-xl overflow-hidden flex-shrink-0"><ProductImage src={p.image_url} name={p.name} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.name}</p>
                    <p className="text-xs text-gray-500">{money(Number(p.price) * qty, symbol)}</p>
                  </div>
                  <div className="flex items-center gap-1 bg-gray-100 rounded-xl">
                    <button aria-label="Quitar uno" onClick={() => setQty(p.id, qty - 1)} className="p-2"><Minus size={16} /></button>
                    <span className="w-5 text-center text-sm font-semibold">{qty}</span>
                    <button aria-label="Agregar uno" onClick={() => setQty(p.id, qty + 1)} className="p-2"><Plus size={16} /></button>
                  </div>
                </div>
              ))}
              <textarea
                value={notes} onChange={e => setNotes(e.target.value)} maxLength={300} rows={2}
                placeholder="Notas (sin azúcar, extra topping...)"
                className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
            <div className="p-4 border-t border-gray-100">
              <div className="flex justify-between font-bold text-lg mb-3"><span>Total</span><span>{money(total, symbol)}</span></div>
              <button
                disabled={send.isPending || lines.length === 0} onClick={() => send.mutate()}
                className="w-full bg-brand-900 text-white rounded-2xl py-4 font-semibold disabled:opacity-50"
              >{send.isPending ? 'Enviando…' : 'Enviar pedido'}</button>
              <p className="text-xs text-gray-400 text-center mt-2">El pago se hace en caja.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
