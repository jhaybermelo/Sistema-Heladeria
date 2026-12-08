import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ImageOff, Minus, Plus, ShoppingBag, X, CheckCircle2, ChevronLeft, ChevronRight, ArrowLeft, Check } from 'lucide-react';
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

function Decor() {
  return (
    <>
      <div className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-10 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl" />
    </>
  );
}

function emojiFor(name: string): string {
  const n = name.toLowerCase();
  if (n === 'todos') return '✨';
  if (n.includes('helado')) return '🍦';
  if (n.includes('ensalada') || n.includes('fruta')) return '🥗';
  if (n.includes('bebida') || n.includes('malteada') || n.includes('jugo')) return '🥤';
  if (n.includes('postre') || n.includes('torta')) return '🍰';
  if (n.includes('comida') || n.includes('pizza')) return '🍕';
  if (n.includes('topping') || n.includes('salsa')) return '🍫';
  return '🍽️';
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
        <button aria-label="Foto anterior" onClick={e => { e.stopPropagation(); goTo(index - 1); }}
          className="absolute left-1 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full p-1">
          <ChevronLeft size={16} />
        </button>
      )}
      {index < urls.length - 1 && (
        <button aria-label="Foto siguiente" onClick={e => { e.stopPropagation(); goTo(index + 1); }}
          className="absolute right-1 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full p-1">
          <ChevronRight size={16} />
        </button>
      )}
      <div className="absolute bottom-1.5 inset-x-0 flex justify-center gap-1.5">
        {urls.map((u, i) => (
          <button key={u} aria-label={`Ver foto ${i + 1}`} onClick={e => { e.stopPropagation(); goTo(i); }}
            className={clsx('h-1.5 rounded-full transition-all', i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/60')} />
        ))}
      </div>
    </div>
  );
}

/** Vista de detalle del producto (PDP). Se superpone al listado para conservar su posición. */
function ProductDetail({
  product: p, symbol, inCart, onClose, onConfirm,
}: {
  product: PublicProduct;
  symbol: string;
  inCart: number;
  onClose: () => void;
  onConfirm: (qty: number) => void;
}) {
  const [qty, setLocalQty] = useState(inCart || 1);
  const urls = p.image_urls?.length ? p.image_urls : p.image_url ? [p.image_url] : [];

  // Mientras el detalle está abierto, el listado de atrás no se desplaza.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label={p.name} className="fixed inset-0 z-30 overflow-y-auto bg-white">
      <div className="max-w-2xl mx-auto min-h-full flex flex-col">
        <div className="relative aspect-square w-full max-h-[45vh]">
          <PhotoCarousel urls={urls} name={p.name} />
          <button aria-label="Volver al menú" onClick={onClose}
            className="absolute top-4 left-4 h-11 w-11 rounded-full bg-white text-brand-900 shadow-lg flex items-center justify-center active:scale-95">
            <ArrowLeft size={22} />
          </button>
        </div>

        <div className="relative -mt-4 rounded-t-3xl bg-white px-5 pt-6 pb-6 flex-1">
          {p.category_name && (
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">{emojiFor(p.category_name)} {p.category_name}</p>
          )}
          <h2 className="text-2xl font-extrabold text-gray-900 mt-1">{p.name}</h2>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="bg-amber-400 text-brand-950 font-extrabold text-lg px-4 py-1 rounded-full">{money(Number(p.price), symbol)}</span>
            {p.size && <span className="bg-brand-50 text-brand-900 text-sm font-semibold px-3 py-1.5 rounded-full">📏 {p.size}</span>}
            {!p.available && <span className="bg-gray-900 text-white text-sm font-semibold px-3 py-1.5 rounded-full">Agotado</span>}
          </div>

          {p.description && (
            <section className="mt-6">
              <h3 className="font-bold text-gray-900">Descripción</h3>
              <p className="text-gray-600 mt-1.5 leading-relaxed whitespace-pre-line">{p.description}</p>
            </section>
          )}

          {p.includes?.length > 0 && (
            <section className="mt-6">
              <h3 className="font-bold text-gray-900">¿Qué trae?</h3>
              <ul className="mt-2 space-y-2">
                {p.includes.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-gray-700">
                    <span className="mt-0.5 h-5 w-5 rounded-full bg-brand-100 text-brand-800 flex items-center justify-center flex-shrink-0">
                      <Check size={13} strokeWidth={3} />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="sticky bottom-0 bg-white border-t border-gray-100 p-4 flex items-center gap-3">
          <div className="flex items-center bg-brand-50 text-brand-900 rounded-2xl">
            <button aria-label="Quitar uno" disabled={!p.available || qty <= 1} onClick={() => setLocalQty(qty - 1)} className="p-3.5 disabled:opacity-30"><Minus size={18} strokeWidth={3} /></button>
            <span className="w-7 text-center font-extrabold text-lg">{qty}</span>
            <button aria-label="Agregar uno" disabled={!p.available || qty >= 20} onClick={() => setLocalQty(qty + 1)} className="p-3.5 disabled:opacity-30"><Plus size={18} strokeWidth={3} /></button>
          </div>
          <button
            disabled={!p.available} onClick={() => onConfirm(qty)}
            className="flex-1 bg-brand-900 text-white rounded-2xl py-3.5 font-extrabold shadow-lg active:scale-[0.98] transition-transform disabled:bg-gray-300 disabled:shadow-none"
          >
            {!p.available ? 'Agotado' : `${inCart ? 'Actualizar' : 'Agregar'} · ${money(Number(p.price) * qty, symbol)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PublicOrder() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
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

  // El detalle abierto va en la URL (?producto=ID): el botón "atrás" del celular vuelve al menú.
  const detail = byId.get(Number(params.get('producto')));
  const openDetail = (id: number) => {
    const next = new URLSearchParams(params);
    next.set('producto', String(id));
    setParams(next, { state: { fromList: true } });
  };
  const closeDetail = () => {
    if ((location.state as { fromList?: boolean } | null)?.fromList) { navigate(-1); return; }
    const next = new URLSearchParams(params);
    next.delete('producto');
    setParams(next, { replace: true });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-brand-950 via-brand-900 to-brand-600 flex items-center justify-center">
        <div className="animate-spin h-10 w-10 border-4 border-white/80 border-t-transparent rounded-full" />
      </div>
    );
  }
  if (isError || !menu) {
    return <div className="min-h-screen flex items-center justify-center p-6 text-center text-gray-600">No pudimos cargar el menú. Recarga la página.</div>;
  }

  if (done) {
    return (
      <div className="relative overflow-hidden min-h-screen flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-brand-950 via-brand-900 to-brand-600 text-white">
        <Decor />
        <div className="relative h-24 w-24 rounded-full bg-white flex items-center justify-center shadow-2xl animate-pop">
          <CheckCircle2 size={56} className="text-brand-600" />
        </div>
        <h1 className="relative text-3xl font-extrabold mt-6">¡Pedido enviado!</h1>
        <p className="relative text-white/80 mt-2">Ya lo recibimos en la cocina</p>
        <div className="relative mt-6 bg-white text-gray-900 rounded-3xl shadow-2xl px-8 py-5 w-full max-w-xs">
          <p className="text-xs uppercase tracking-widest text-gray-400">Mesa</p>
          <p className="text-5xl font-extrabold text-brand-900 leading-none">{mesa}</p>
          <div className="border-t border-dashed border-gray-200 my-4" />
          <div className="flex justify-between text-sm text-gray-500"><span>Pedido</span><span>#{done.id}</span></div>
          <div className="flex justify-between font-bold text-lg mt-1"><span>Total</span><span>{money(Number(done.total), symbol)}</span></div>
        </div>
        <p className="relative text-white/70 text-sm mt-4">El pago lo haces en caja cuando quieras.</p>
        <button onClick={() => setDone(null)} className="relative mt-8 bg-amber-400 text-brand-950 px-8 py-3.5 rounded-2xl font-bold shadow-lg active:scale-95 transition-transform">
          Hacer otro pedido
        </button>
      </div>
    );
  }

  if (!mesa) {
    return (
      <div className="relative overflow-hidden min-h-screen flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-brand-950 via-brand-900 to-brand-600 text-white">
        <Decor />
        {menu.logo_url ? (
          <img src={menu.logo_url} alt="" className="relative h-24 w-24 object-contain rounded-full bg-white p-2 shadow-2xl" />
        ) : (
          <div className="relative h-24 w-24 rounded-full bg-white flex items-center justify-center text-5xl shadow-2xl">🍦</div>
        )}
        <h1 className="relative text-3xl font-extrabold mt-5">{menu.business_name}</h1>
        <p className="relative text-white/80 mt-1">Pide desde tu mesa, sin esperar</p>

        <div className="relative mt-8 bg-white text-gray-900 rounded-3xl shadow-2xl p-6 w-full max-w-sm">
          <p className="font-bold text-lg">¿En qué mesa estás?</p>
          <div className="grid grid-cols-4 gap-2 mt-4">
            {Array.from({ length: 12 }, (_, i) => i + 1).map(n => (
              <button key={n} onClick={() => setMesaInput(String(n))}
                className={clsx('rounded-xl py-3 font-bold text-lg transition-all active:scale-95',
                  mesaInput === String(n) ? 'bg-brand-900 text-white shadow-md' : 'bg-brand-50 text-brand-900 hover:bg-brand-100')}>
                {n}
              </button>
            ))}
          </div>
          <input
            type="number" inputMode="numeric" min={1} max={999} value={mesaInput}
            onChange={e => setMesaInput(e.target.value)}
            placeholder="u otro número"
            className="mt-3 w-full text-center text-lg border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          <p className="text-xs text-gray-400 mt-3">Toca tu mesa y el menú aparece al instante.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-50 to-gray-50 pb-32">
      <header className="relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-600 text-white">
        <Decor />
        <div className="relative max-w-4xl mx-auto px-5 pt-6 pb-10 flex items-center gap-4">
          {menu.logo_url ? (
            <img src={menu.logo_url} alt="" className="h-16 w-16 object-contain rounded-full bg-white p-1.5 shadow-xl flex-shrink-0" />
          ) : (
            <div className="h-16 w-16 rounded-full bg-white flex items-center justify-center text-3xl shadow-xl flex-shrink-0">🍦</div>
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold leading-tight">{menu.business_name}</h1>
            <p className="text-white/80 text-xs sm:text-sm mt-0.5">Pide desde tu mesa</p>
          </div>
          <div className="text-center bg-amber-400 text-brand-950 rounded-2xl px-4 py-2 shadow-lg flex-shrink-0">
            <p className="text-[10px] font-bold uppercase tracking-widest leading-none">Mesa</p>
            <p className="text-2xl font-extrabold leading-none mt-0.5">{mesa}</p>
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-20 -mt-5 rounded-t-3xl bg-white/95 backdrop-blur shadow-md">
        <div className="max-w-4xl mx-auto px-4 py-3 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categories.map(c => (
            <button
              key={c} onClick={() => setCategory(c)}
              className={clsx('whitespace-nowrap px-4 py-2 rounded-full text-sm font-semibold transition-all active:scale-95 flex items-center gap-1.5',
                category === c ? 'bg-brand-900 text-white shadow-md' : 'bg-gray-100 text-gray-700 hover:bg-gray-200')}
            ><span>{emojiFor(c)}</span>{c}</button>
          ))}
        </div>
      </div>

      <main className="max-w-4xl mx-auto p-4 grid grid-cols-2 md:grid-cols-3 gap-4">
        {visible.length === 0 && <p className="col-span-full text-center text-gray-500 py-12">No hay productos en esta categoría.</p>}
        {visible.map(p => {
          const qty = cart[p.id] ?? 0;
          return (
            <div key={p.id} className={clsx('bg-white rounded-3xl overflow-hidden shadow-md shadow-brand-900/5 ring-1 ring-black/5 flex flex-col transition-shadow hover:shadow-lg', !p.available && 'opacity-60', qty > 0 && 'ring-2 ring-brand-500')}>
              <div className="aspect-[4/3] w-full overflow-hidden relative cursor-pointer" onClick={() => openDetail(p.id)}>
                <PhotoCarousel urls={p.image_urls?.length ? p.image_urls : p.image_url ? [p.image_url] : []} name={p.name} />
                <span className="absolute top-2 right-2 bg-amber-400 text-brand-950 font-extrabold text-sm px-3 py-1 rounded-full shadow-md">
                  {money(Number(p.price), symbol)}
                </span>
                {!p.available && <span className="absolute top-2 left-2 bg-gray-900/85 text-white text-xs font-semibold px-2.5 py-1 rounded-full">Agotado</span>}
              </div>
              <div className="p-3.5 flex flex-col flex-1">
                <button type="button" onClick={() => openDetail(p.id)} className="text-left">
                  <span className="block font-bold text-gray-900 leading-tight">{p.name}</span>
                  {p.description && <span className="text-xs text-gray-500 mt-1 line-clamp-2">{p.description}</span>}
                  <span className="block text-xs font-bold text-brand-600 mt-1.5">Ver detalle →</span>
                </button>
                <div className="mt-auto pt-3">
                  {qty === 0 ? (
                    <button
                      disabled={!p.available} onClick={() => setQty(p.id, 1)}
                      className="w-full bg-brand-900 hover:bg-brand-800 text-white rounded-2xl py-2.5 text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all disabled:bg-gray-300 disabled:shadow-none"
                    ><Plus size={16} strokeWidth={3} /> Agregar</button>
                  ) : (
                    <div className="flex items-center justify-between bg-brand-900 text-white rounded-2xl shadow-sm">
                      <button aria-label="Quitar uno" onClick={() => setQty(p.id, qty - 1)} className="p-3 active:scale-90 transition-transform"><Minus size={18} strokeWidth={3} /></button>
                      <span className="font-extrabold text-lg">{qty}</span>
                      <button aria-label="Agregar uno" onClick={() => setQty(p.id, qty + 1)} className="p-3 active:scale-90 transition-transform"><Plus size={18} strokeWidth={3} /></button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </main>

      {detail && (
        <ProductDetail
          key={detail.id}
          product={detail}
          symbol={symbol}
          inCart={cart[detail.id] ?? 0}
          onClose={closeDetail}
          onConfirm={qty => { setQty(detail.id, qty); closeDetail(); }}
        />
      )}

      {count > 0 && !cartOpen && !detail && (
        <div className="fixed bottom-0 inset-x-0 p-4 z-30">
          <button
            onClick={() => setCartOpen(true)}
            className="max-w-4xl mx-auto w-full bg-gradient-to-r from-amber-400 to-amber-300 text-brand-950 rounded-3xl px-5 py-4 flex items-center justify-between shadow-2xl shadow-brand-900/40 active:scale-[0.98] transition-transform animate-pop"
          >
            <span className="flex items-center gap-3 font-bold">
              <span className="relative">
                <ShoppingBag size={24} />
                <span className="absolute -top-2 -right-2 bg-brand-900 text-white text-[11px] font-extrabold h-5 min-w-5 px-1 rounded-full flex items-center justify-center">{count}</span>
              </span>
              Ver mi pedido
            </span>
            <span className="font-extrabold text-lg">{money(total, symbol)}</span>
          </button>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-black/60 backdrop-blur-sm" onClick={() => setCartOpen(false)}>
          <div className="bg-white rounded-t-[2rem] max-h-[90vh] flex flex-col max-w-2xl w-full mx-auto shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-gray-300" />
            <div className="flex items-center justify-between px-5 pt-3 pb-3 border-b border-gray-100">
              <div>
                <h2 className="font-extrabold text-xl text-gray-900">Tu pedido</h2>
                <p className="text-sm text-brand-700 font-semibold">Mesa {mesa}</p>
              </div>
              <button aria-label="Cerrar" onClick={() => setCartOpen(false)} className="p-2 rounded-full bg-gray-100 text-gray-600"><X size={20} /></button>
            </div>
            <div className="overflow-y-auto p-5 space-y-4">
              {lines.map(({ product: p, qty }) => (
                <div key={p.id} className="flex items-center gap-3">
                  <div className="h-16 w-16 rounded-2xl overflow-hidden flex-shrink-0 ring-1 ring-black/5"><ProductImage src={p.image_url} name={p.name} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{p.name}</p>
                    <p className="text-sm font-bold text-brand-800">{money(Number(p.price) * qty, symbol)}</p>
                  </div>
                  <div className="flex items-center bg-brand-50 text-brand-900 rounded-2xl">
                    <button aria-label="Quitar uno" onClick={() => setQty(p.id, qty - 1)} className="p-2.5 active:scale-90 transition-transform"><Minus size={16} strokeWidth={3} /></button>
                    <span className="w-6 text-center font-extrabold">{qty}</span>
                    <button aria-label="Agregar uno" onClick={() => setQty(p.id, qty + 1)} className="p-2.5 active:scale-90 transition-transform"><Plus size={16} strokeWidth={3} /></button>
                  </div>
                </div>
              ))}
              <textarea
                value={notes} onChange={e => setNotes(e.target.value)} maxLength={300} rows={2}
                placeholder="📝 Notas (sin azúcar, extra topping...)"
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              {error && <p className="text-sm text-red-600 font-medium">{error}</p>}
            </div>
            <div className="p-5 border-t border-gray-100 bg-gray-50 rounded-b-none">
              <div className="flex justify-between items-baseline mb-3"><span className="text-gray-500 font-medium">Total</span><span className="font-extrabold text-2xl text-gray-900">{money(total, symbol)}</span></div>
              <button
                disabled={send.isPending || lines.length === 0} onClick={() => send.mutate()}
                className="w-full bg-gradient-to-r from-brand-900 to-brand-600 text-white rounded-2xl py-4 text-lg font-extrabold shadow-lg active:scale-[0.98] transition-transform disabled:opacity-50"
              >{send.isPending ? 'Enviando…' : 'Enviar pedido 🚀'}</button>
              <p className="text-xs text-gray-400 text-center mt-2">El pago se hace en caja.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
