import api from './client';

export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  unit_price: string;
  quantity: number;
}

export interface Order {
  id: number;
  table_number: number;
  notes: string | null;
  status: 'pending' | 'paid' | 'cancelled';
  total: string;
  sale_id: number | null;
  created_at: string;
  items: OrderItem[];
}

export interface PublicProduct {
  id: number;
  name: string;
  description: string | null;
  price: string;
  category_id: number | null;
  category_name: string | null;
  image_url: string | null;
  image_urls: string[];
  size: string | null;
  includes: string[];
  available: boolean;
}

export interface PublicMenu {
  business_name: string;
  currency_symbol: string;
  logo_url: string | null;
  products: PublicProduct[];
}

// ── Público (sin login) ──
export const getPublicMenu = async (): Promise<PublicMenu> =>
  (await api.get<PublicMenu>('/public/menu')).data;

export const createPublicOrder = async (data: {
  table_number: number;
  items: { product_id: number; quantity: number }[];
  notes?: string;
}) => (await api.post<{ id: number; table_number: number; total: string }>('/public/orders', data)).data;

// ── Administración ──
export const getOrders = async (status: string): Promise<Order[]> =>
  (await api.get<Order[]>('/orders', { params: { status } })).data;

export const getPendingOrdersCount = async (): Promise<number> =>
  (await api.get<{ count: number }>('/orders/pending-count')).data.count;

export const payOrder = async (id: number, payment_method: string): Promise<Order> =>
  (await api.post<Order>(`/orders/${id}/pay`, { payment_method })).data;

export const cancelOrder = async (id: number): Promise<Order> =>
  (await api.post<Order>(`/orders/${id}/cancel`)).data;
