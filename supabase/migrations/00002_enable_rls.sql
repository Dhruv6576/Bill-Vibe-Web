-- ====================================================================
-- BillVibe — Migration 00002: Enable Row Level Security (RLS)
-- Multi-Tenant Data Isolation with High-Performance Policies
-- ====================================================================

-- 1. Helper Function for Fast, Non-Recursive Business Membership Checks
CREATE OR REPLACE FUNCTION public.has_business_access(check_business_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.businesses
        WHERE id = check_business_id AND owner_id = auth.uid()
    ) OR EXISTS (
        SELECT 1 FROM public.business_members
        WHERE business_id = check_business_id AND user_id = auth.uid()
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- 2. Enable RLS on All Tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 3. PROFILES Policies
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile" ON public.profiles
    FOR SELECT USING (id = auth.uid());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
    FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
    FOR INSERT WITH CHECK (id = auth.uid());

-- 4. BUSINESSES Policies
DROP POLICY IF EXISTS "Users can read businesses they own or belong to" ON public.businesses;
CREATE POLICY "Users can read businesses they own or belong to" ON public.businesses
    FOR SELECT USING (owner_id = auth.uid() OR public.has_business_access(id));

DROP POLICY IF EXISTS "Authenticated users can create businesses" ON public.businesses;
CREATE POLICY "Authenticated users can create businesses" ON public.businesses
    FOR INSERT WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owners can update their businesses" ON public.businesses;
CREATE POLICY "Owners can update their businesses" ON public.businesses
    FOR UPDATE USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owners can delete their businesses" ON public.businesses;
CREATE POLICY "Owners can delete their businesses" ON public.businesses
    FOR DELETE USING (owner_id = auth.uid());

-- 5. BUSINESS MEMBERS Policies
DROP POLICY IF EXISTS "Members can read team members of their businesses" ON public.business_members;
CREATE POLICY "Members can read team members of their businesses" ON public.business_members
    FOR SELECT USING (user_id = auth.uid() OR public.has_business_access(business_id));

DROP POLICY IF EXISTS "Owners can manage team members" ON public.business_members;
CREATE POLICY "Owners can manage team members" ON public.business_members
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = business_id AND b.owner_id = auth.uid())
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = business_id AND b.owner_id = auth.uid())
    );

-- 6. Child Tables with business_id (Tenancy Isolation)
-- Parties
DROP POLICY IF EXISTS "Manage parties" ON public.parties;
CREATE POLICY "Manage parties" ON public.parties
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Product Categories
DROP POLICY IF EXISTS "Manage product_categories" ON public.product_categories;
CREATE POLICY "Manage product_categories" ON public.product_categories
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Products
DROP POLICY IF EXISTS "Manage products" ON public.products;
CREATE POLICY "Manage products" ON public.products
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Inventory Transactions
DROP POLICY IF EXISTS "Manage inventory_transactions" ON public.inventory_transactions;
CREATE POLICY "Manage inventory_transactions" ON public.inventory_transactions
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Invoices
DROP POLICY IF EXISTS "Manage invoices" ON public.invoices;
CREATE POLICY "Manage invoices" ON public.invoices
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Invoice Items
DROP POLICY IF EXISTS "Manage invoice_items" ON public.invoice_items;
CREATE POLICY "Manage invoice_items" ON public.invoice_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND public.has_business_access(i.business_id))
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND public.has_business_access(i.business_id))
    );

-- Quotations
DROP POLICY IF EXISTS "Manage quotations" ON public.quotations;
CREATE POLICY "Manage quotations" ON public.quotations
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Quotation Items
DROP POLICY IF EXISTS "Manage quotation_items" ON public.quotation_items;
CREATE POLICY "Manage quotation_items" ON public.quotation_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.quotations q WHERE q.id = quotation_id AND public.has_business_access(q.business_id))
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM public.quotations q WHERE q.id = quotation_id AND public.has_business_access(q.business_id))
    );

-- Payments
DROP POLICY IF EXISTS "Manage payments" ON public.payments;
CREATE POLICY "Manage payments" ON public.payments
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Expense Categories
DROP POLICY IF EXISTS "Manage expense_categories" ON public.expense_categories;
CREATE POLICY "Manage expense_categories" ON public.expense_categories
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Expenses
DROP POLICY IF EXISTS "Manage expenses" ON public.expenses;
CREATE POLICY "Manage expenses" ON public.expenses
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Purchases
DROP POLICY IF EXISTS "Manage purchases" ON public.purchases;
CREATE POLICY "Manage purchases" ON public.purchases
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Purchase Items
DROP POLICY IF EXISTS "Manage purchase_items" ON public.purchase_items;
CREATE POLICY "Manage purchase_items" ON public.purchase_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.purchases p WHERE p.id = purchase_id AND public.has_business_access(p.business_id))
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM public.purchases p WHERE p.id = purchase_id AND public.has_business_access(p.business_id))
    );

-- Returns & Notes
DROP POLICY IF EXISTS "Manage sales_returns" ON public.sales_returns;
CREATE POLICY "Manage sales_returns" ON public.sales_returns
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

DROP POLICY IF EXISTS "Manage purchase_returns" ON public.purchase_returns;
CREATE POLICY "Manage purchase_returns" ON public.purchase_returns
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

DROP POLICY IF EXISTS "Manage credit_notes" ON public.credit_notes;
CREATE POLICY "Manage credit_notes" ON public.credit_notes
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

DROP POLICY IF EXISTS "Manage debit_notes" ON public.debit_notes;
CREATE POLICY "Manage debit_notes" ON public.debit_notes
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Notifications
DROP POLICY IF EXISTS "Manage notifications" ON public.notifications;
CREATE POLICY "Manage notifications" ON public.notifications
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));

-- Audit Logs
DROP POLICY IF EXISTS "Manage audit_logs" ON public.audit_logs;
CREATE POLICY "Manage audit_logs" ON public.audit_logs
    FOR ALL USING (public.has_business_access(business_id))
    WITH CHECK (public.has_business_access(business_id));
