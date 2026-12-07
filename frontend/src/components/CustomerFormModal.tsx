import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { createCustomer, updateCustomer, type Customer, type CustomerCreate } from '../api/customers';

export function CustomerFormModal({
  existing,
  onClose,
  onSaved,
  initialName = '',
}: {
  existing: Customer | null;
  onClose: () => void;
  /** Se llama con el cliente guardado (útil para seleccionarlo en el POS). */
  onSaved?: (customer: Customer) => void;
  initialName?: string;
}) {
  const qc = useQueryClient();
  const isEdit = !!existing;

  const [form, setForm] = useState<CustomerCreate>({
    full_name: existing?.full_name ?? initialName,
    email: existing?.email ?? '',
    phone: existing?.phone ?? '',
    document_id: existing?.document_id ?? '',
    address: existing?.address ?? '',
    notes: existing?.notes ?? '',
  });

  const set = (field: keyof CustomerCreate) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [field]: e.target.value }));

  const mutation = useMutation({
    mutationFn: () => isEdit
      ? updateCustomer(existing!.id, form)
      : createCustomer(form),
    onSuccess: (saved) => {
      toast.success(isEdit ? 'Cliente actualizado' : 'Cliente creado');
      qc.invalidateQueries({ queryKey: ['customers'] });
      onSaved?.(saved);
      onClose();
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      toast.error(typeof detail === 'string' ? detail : 'Error al guardar');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim()) { toast.error('El nombre es obligatorio'); return; }
    mutation.mutate();
  };

  const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500';
  const labelCls = 'text-xs font-medium text-gray-600 block mb-1';

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">
            {isEdit ? 'Editar cliente' : 'Nuevo cliente'}
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div>
            <label className={labelCls}>Nombre completo <span className="text-red-500">*</span></label>
            <input type="text" className={inputCls} value={form.full_name} onChange={set('full_name')} autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Teléfono</label>
              <input type="tel" className={inputCls} value={form.phone ?? ''} onChange={set('phone')} placeholder="Ej: 3001234567" />
            </div>
            <div>
              <label className={labelCls}>Documento (cédula/NIT)</label>
              <input type="text" className={inputCls} value={form.document_id ?? ''} onChange={set('document_id')} placeholder="Ej: 12345678" />
            </div>
          </div>
          <div>
            <label className={labelCls}>Email</label>
            <input type="email" className={inputCls} value={form.email ?? ''} onChange={set('email')} placeholder="correo@ejemplo.com" />
          </div>
          <div>
            <label className={labelCls}>Dirección</label>
            <input type="text" className={inputCls} value={form.address ?? ''} onChange={set('address')} placeholder="Calle, barrio…" />
          </div>
          <div>
            <label className={labelCls}>Notas</label>
            <textarea
              className={`${inputCls} resize-none`}
              rows={2}
              value={form.notes ?? ''}
              onChange={set('notes')}
              placeholder="Observaciones adicionales…"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 border border-gray-300 rounded-lg py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex-1 bg-brand-900 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-brand-800 disabled:opacity-50 transition-colors"
            >
              {mutation.isPending ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
