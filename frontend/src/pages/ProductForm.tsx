import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { getProduct, createProduct, updateProduct, getCategories, addProductImage, deleteProductImage } from '../api/products';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';

const schema = z.object({
  name: z.string().min(1, 'Requerido'),
  sku: z.string().min(1, 'Requerido'),
  barcode: z.string().optional(),
  description: z.string().optional(),
  size: z.string().optional(),
  includes: z.string().optional(),
  price: z.string().min(1, 'Requerido'),
  cost: z.string().optional(),
  quantity: z.number().int().min(0),
  low_stock_threshold: z.number().int().min(0),
  category_id: z.number().optional().nullable(),
});

type FormData = z.infer<typeof schema>;

export function ProductForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const { data: product } = useQuery({
    queryKey: ['product', id],
    queryFn: () => getProduct(Number(id)),
    enabled: isEdit,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: getCategories,
  });

  const MAX_PHOTOS = 8;
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [removedIds, setRemovedIds] = useState<number[]>([]);
  const keptImages = (product?.images ?? []).filter(i => !removedIds.includes(i.id));
  const newPreviews = useMemo(() => newFiles.map(f => URL.createObjectURL(f)), [newFiles]);
  useEffect(() => () => newPreviews.forEach(u => URL.revokeObjectURL(u)), [newPreviews]);
  const totalPhotos = keptImages.length + newFiles.length;

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { quantity: 0, low_stock_threshold: 5 },
  });

  useEffect(() => {
    if (product) {
      reset({
        name: product.name,
        sku: product.sku,
        barcode: product.barcode ?? '',
        description: product.description ?? '',
        size: typeof product.attributes?.tamano === 'string' ? product.attributes.tamano : '',
        includes: Array.isArray(product.attributes?.contenido) ? product.attributes.contenido.join('\n') : '',
        price: product.price,
        cost: product.cost ?? '',
        quantity: product.quantity,
        low_stock_threshold: product.low_stock_threshold,
        category_id: product.category_id,
      });
    }
  }, [product, reset]);

  const mutation = useMutation({
    mutationFn: async ({ size, includes, ...data }: FormData) => {
      // "Tamaño" y "Qué trae" viven en attributes; se conservan las demás claves.
      const attributes: Record<string, unknown> = { ...product?.attributes };
      const items = (includes ?? '').split('\n').map(l => l.trim()).filter(Boolean);
      if (size?.trim()) attributes.tamano = size.trim(); else delete attributes.tamano;
      if (items.length) attributes.contenido = items; else delete attributes.contenido;
      const payload = { ...data, attributes };
      const saved = isEdit ? await updateProduct(Number(id), payload) : await createProduct(payload);
      const failures: string[] = [];
      for (const imageId of removedIds) {
        try { await deleteProductImage(saved.id, imageId); } catch { failures.push('no se pudo quitar una foto'); }
      }
      for (const file of newFiles) {
        try { await addProductImage(saved.id, file); } catch (e) {
          const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
          failures.push(`${file.name}: ${msg ?? 'error'}`);
        }
      }
      if (failures.length) toast.error(`Producto guardado, pero con problemas en las fotos: ${failures.join('; ')}`);
      return saved;
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Producto actualizado' : 'Producto creado');
      qc.invalidateQueries({ queryKey: ['products'] });
      navigate('/inventario');
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg ?? 'Error al guardar');
    },
  });

  return (
    <div className="p-8 max-w-2xl">
      <div className="flex items-center gap-3 mb-6">
        <Link to="/inventario" className="text-gray-400 hover:text-gray-600 text-sm">← Volver</Link>
        <h2 className="text-2xl font-bold text-gray-900">{isEdit ? 'Editar Producto' : 'Nuevo Producto'}</h2>
      </div>

      <form onSubmit={handleSubmit(d => mutation.mutate(d as FormData))} className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Input label="Nombre *" {...register('name')} error={errors.name?.message} />
          <Input label="SKU *" {...register('sku')} error={errors.sku?.message} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label="Código de barras" {...register('barcode')} placeholder="EAN-13, UPC..." />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Categoría</label>
            <select
              {...register('category_id', { valueAsNumber: true })}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Sin categoría</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <fieldset className="space-y-4 border border-gray-200 rounded-xl p-4">
          <legend className="px-1 text-sm font-semibold text-gray-700">Información para el cliente (detalle del producto)</legend>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Descripción</label>
            <textarea
              rows={3} {...register('description')} placeholder="Cómo es, a qué sabe, cómo se prepara…"
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <Input label="Tamaño o porción" {...register('size')} placeholder="Ej: Copa de 12 oz · para 1 persona" />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">¿Qué trae? <span className="font-normal text-gray-400">(un ingrediente por línea)</span></label>
            <textarea
              rows={4} {...register('includes')} placeholder={'Fresa\nMango\n2 bolas de helado\nCrema chantilly'}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </fieldset>
        <div>
          <label className="text-sm font-medium text-gray-700">
            Fotos ({totalPhotos}/{MAX_PHOTOS}) <span className="font-normal text-gray-400">— la primera es la portada</span>
          </label>
          <div className="flex flex-wrap gap-3 mt-2">
            {keptImages.map((img, idx) => (
              <div key={img.id} className="relative h-24 w-24 rounded-xl overflow-hidden border border-gray-200">
                <img src={img.url} alt="" className="h-full w-full object-contain bg-gray-50" />
                {idx === 0 && <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[10px] text-center py-0.5">Portada</span>}
                <button type="button" aria-label="Quitar foto" onClick={() => setRemovedIds(r => [...r, img.id])}
                  className="absolute top-1 right-1 bg-white/90 text-red-600 rounded-full h-5 w-5 text-xs leading-5 text-center shadow">×</button>
              </div>
            ))}
            {newPreviews.map((url, idx) => (
              <div key={url} className="relative h-24 w-24 rounded-xl overflow-hidden border-2 border-dashed border-brand-300">
                <img src={url} alt="" className="h-full w-full object-contain bg-gray-50" />
                <span className="absolute bottom-0 inset-x-0 bg-brand-900/80 text-white text-[10px] text-center py-0.5">Nueva</span>
                <button type="button" aria-label="Quitar foto" onClick={() => setNewFiles(f => f.filter((_, i) => i !== idx))}
                  className="absolute top-1 right-1 bg-white/90 text-red-600 rounded-full h-5 w-5 text-xs leading-5 text-center shadow">×</button>
              </div>
            ))}
            {totalPhotos < MAX_PHOTOS && (
              <label className="h-24 w-24 rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-400 hover:border-brand-400 hover:text-brand-600 cursor-pointer text-xs text-center">
                <span className="text-2xl leading-none">+</span>
                Agregar fotos
                <input
                  type="file" multiple accept="image/png,image/jpeg,image/webp" className="hidden"
                  onChange={e => {
                    const picked = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    const ok = picked.filter(f => {
                      if (f.size > 5 * 1024 * 1024) { toast.error(`${f.name} supera 5 MB`); return false; }
                      return true;
                    });
                    setNewFiles(prev => [...prev, ...ok].slice(0, MAX_PHOTOS - keptImages.length));
                  }}
                />
              </label>
            )}
          </div>
        </div>
        <div className={`grid gap-4 ${isAdmin ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <Input label="Precio de venta *" type="number" step="0.01" {...register('price')} error={errors.price?.message} />
          {isAdmin && <Input label="Costo" type="number" step="0.01" {...register('cost')} />}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label="Cantidad en stock" type="number" {...register('quantity', { valueAsNumber: true })} />
          <Input label="Umbral de stock bajo" type="number" {...register('low_stock_threshold', { valueAsNumber: true })} />
        </div>

        <div className="flex gap-3 pt-2">
          <Button type="submit" loading={mutation.isPending}>
            {isEdit ? 'Guardar cambios' : 'Crear producto'}
          </Button>
          <Button type="button" variant="secondary" onClick={() => navigate('/inventario')}>
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  );
}
