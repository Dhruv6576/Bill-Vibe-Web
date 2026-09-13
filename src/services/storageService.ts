import { supabaseSync } from './supabaseSync';
import {
  Business,
  BusinessMember,
  Party,
  Product,
  ProductCategory,
  Invoice,
  Quotation,
  Payment,
  Expense,
  ExpenseCategory,
  Purchase,
  InventoryTransaction,
  InventoryTransactionType,
  Notification,
  AuditLog,
  Profile,
  BOM,
  ProductionRun,
  ProductMovementHistoryItem,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const STORAGE_KEYS = {
  PROFILES: 'billvibe_profiles',
  BUSINESSES: 'billvibe_businesses',
  BUSINESS_MEMBERS: 'billvibe_business_members',
  PARTIES: 'billvibe_parties',
  CATEGORIES: 'billvibe_categories',
  PRODUCTS: 'billvibe_products',
  BOMS: 'billvibe_boms',
  PRODUCTION_RUNS: 'billvibe_production_runs',
  INVENTORY_TX: 'billvibe_inventory_transactions',
  INVOICES: 'billvibe_invoices',
  QUOTATIONS: 'billvibe_quotations',
  PAYMENTS: 'billvibe_payments',
  EXPENSES: 'billvibe_expenses',
  EXPENSE_CATEGORIES: 'billvibe_expense_categories',
  PURCHASES: 'billvibe_purchases',
  NOTIFICATIONS: 'billvibe_notifications',
  AUDIT_LOGS: 'billvibe_audit_logs',
  ACTIVE_BUSINESS_ID: 'billvibe_active_business_id',
  CURRENT_USER: 'billvibe_current_user',
};

// Initial Seed Data - VoltCraft Power & Electronics Manufacturing
const DEFAULT_USER: Profile = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'admin@voltcraftpower.com',
  full_name: 'Dhruv Patel',
  avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
  phone: '+91 98765 43210',
  created_at: new Date().toISOString(),
};

const DEFAULT_BUSINESS: Business = {
  id: '11111111-1111-1111-1111-111111111111',
  owner_id: '00000000-0000-0000-0000-000000000001',
  name: 'VoltCraft Electronics & Power Systems',
  business_type: 'Electronics Manufacturing & Assembly',
  tagline: 'Industrial SMPS, Mobile Fast Chargers & Power Electronics Assembly',
  email: 'contact@voltcraftpower.com',
  phone: '+91 98765 43210',
  website: 'https://voltcraftpower.com',
  address_line1: 'Plot 48/B, Electronic Zone, GIDC Industrial Estate',
  address_line2: 'Makarpura',
  city: 'Vadodara',
  state: 'Gujarat',
  state_code: '24',
  pincode: '390010',
  country: 'India',
  is_gst_registered: true,
  gstin: '24AABCV8942M1Z3',
  pan: 'AABCV8942M',
  tax_preference: 'exclusive',
  currency: 'INR',
  currency_symbol: '₹',
  invoice_prefix: 'VC-26',
  starting_invoice_number: 1,
  current_invoice_sequence: 1,
  quotation_prefix: 'VC-QTN',
  purchase_prefix: 'VC-PUR',
  default_payment_terms: 'Due on Receipt',
  default_notes: 'Certified ISO 9001:2015 Electronics Hardware Manufacturer. 1 Year Standard Warranty on SMPS units.',
  default_terms_conditions: '1. All electronic components & assembled units undergo 100% burn-in test.\n2. Warranty void if seal is broken or tampered.\n3. Subject to Vadodara jurisdiction.',
  bank_name: 'State Bank of India',
  account_name: 'VoltCraft Electronics Pvt Ltd',
  account_number: '38910041234567',
  ifsc_code: 'SBIN0001234',
  branch_name: 'Makarpura Industrial Branch',
  upi_id: 'voltcraft@oksbi',
  upi_qr_enabled: true,
  active_template_id: 'modern',
  created_at: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
  updated_at: new Date().toISOString(),
};

const DEFAULT_CATEGORIES: ProductCategory[] = [
  { id: '33333333-3333-3333-3333-333333330001', business_id: DEFAULT_BUSINESS.id, name: 'Semiconductors & Diodes', description: 'Diodes, Rectifiers, Transistors & Regulators', created_at: new Date().toISOString() },
  { id: '33333333-3333-3333-3333-333333330002', business_id: DEFAULT_BUSINESS.id, name: 'Passive Components', description: 'Resistors, High-Voltage Electrolytic Capacitors & Ceramic Caps', created_at: new Date().toISOString() },
  { id: '33333333-3333-3333-3333-333333330003', business_id: DEFAULT_BUSINESS.id, name: 'Transformers & Magnetic Cores', description: 'Ferrite Cores, EE-19 Transformers & Chokes', created_at: new Date().toISOString() },
  { id: '33333333-3333-3333-3333-333333330004', business_id: DEFAULT_BUSINESS.id, name: 'PCBs & Custom Enclosures', description: 'Double Layer FR4 Bare PCBs & ABS Adapter Shells', created_at: new Date().toISOString() },
  { id: '33333333-3333-3333-3333-333333330005', business_id: DEFAULT_BUSINESS.id, name: 'Manufactured Power Supplies (SMPS)', description: 'Assembled Finished Industrial Metal SMPS Power Units', created_at: new Date().toISOString() },
  { id: '33333333-3333-3333-3333-333333330006', business_id: DEFAULT_BUSINESS.id, name: 'Manufactured Fast Chargers', description: 'Assembled 20W/33W USB-C PD Mobile Fast Chargers', created_at: new Date().toISOString() },
];

const DEFAULT_PRODUCTS: Product[] = [
  // Raw Materials / Electronic Components
  {
    id: '44444444-4444-4444-4444-444444440001',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330001',
    category_name: 'Semiconductors & Diodes',
    name: '1N4007 High Voltage Rectifier Diode (1000V 1A)',
    sku: 'DIO-1N4007',
    hsn_code: '85411000',
    description: 'DO-41 Standard Recovery Diode, 1000V Peak Reverse Voltage',
    unit: 'PCS',
    item_type: 'raw_material',
    selling_price: 2.0,
    purchase_price: 0.85,
    last_purchase_price: 0.85,
    avg_cost_price: 0.85,
    min_selling_price: 1.2,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 5000,
    current_stock: 4800,
    low_stock_threshold: 500,
    barcode: '890123456701',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '44444444-4444-4444-4444-444444440002',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330002',
    category_name: 'Passive Components',
    name: '10k Ohm 1/4W Metal Film Resistor (1% Tolerance)',
    sku: 'RES-10K-025W',
    hsn_code: '85332100',
    description: 'Precision Metal Film Axial Leaded Resistors',
    unit: 'PCS',
    item_type: 'raw_material',
    selling_price: 1.0,
    purchase_price: 0.35,
    last_purchase_price: 0.35,
    avg_cost_price: 0.35,
    min_selling_price: 0.6,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 10000,
    current_stock: 9700,
    low_stock_threshold: 1000,
    barcode: '890123456702',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '44444444-4444-4444-4444-444444440003',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330002',
    category_name: 'Passive Components',
    name: '450V 47uF Low-ESR High-Temp Electrolytic Capacitor',
    sku: 'CAP-450V-47UF',
    hsn_code: '85322200',
    description: 'Primary Filter High Voltage Radial Capacitor, 105°C Rated',
    unit: 'PCS',
    item_type: 'raw_material',
    selling_price: 14.0,
    purchase_price: 6.5,
    last_purchase_price: 6.5,
    avg_cost_price: 6.5,
    min_selling_price: 9.0,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 1200,
    current_stock: 1100,
    low_stock_threshold: 200,
    barcode: '890123456703',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '44444444-4444-4444-4444-444444440004',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330003',
    category_name: 'Transformers & Magnetic Cores',
    name: 'EE-19 High Frequency Flyback Ferrite Transformer',
    sku: 'TRF-EE19-SMPS',
    hsn_code: '85043100',
    description: 'Custom Wound 12V High-Frequency Flyback Transformer with triple insulation',
    unit: 'PCS',
    item_type: 'raw_material',
    selling_price: 38.0,
    purchase_price: 18.0,
    last_purchase_price: 18.0,
    avg_cost_price: 18.0,
    min_selling_price: 25.0,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 450,
    current_stock: 400,
    low_stock_threshold: 100,
    barcode: '890123456704',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '44444444-4444-4444-4444-444444440005',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330004',
    category_name: 'PCBs & Custom Enclosures',
    name: '12V 5A Dual-Layer SMPS Blank Bare PCB (FR4)',
    sku: 'PCB-SMPS-12V5A',
    hsn_code: '85340000',
    description: '1.6mm FR4 Glass Epoxy Double Sided HASL Finished Bare Circuit Board',
    unit: 'PCS',
    item_type: 'raw_material',
    selling_price: 45.0,
    purchase_price: 22.0,
    last_purchase_price: 22.0,
    avg_cost_price: 22.0,
    min_selling_price: 30.0,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 300,
    current_stock: 250,
    low_stock_threshold: 50,
    barcode: '890123456705',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '44444444-4444-4444-4444-444444440006',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330001',
    category_name: 'Semiconductors & Diodes',
    name: '13003 NPN High Voltage Power Transistor (TO-126)',
    sku: 'TRN-13003-TO126',
    hsn_code: '85412900',
    description: 'High Speed Power Switching Bipolar Transistor 400V 1.5A',
    unit: 'PCS',
    item_type: 'raw_material',
    selling_price: 9.0,
    purchase_price: 4.2,
    last_purchase_price: 4.2,
    avg_cost_price: 4.2,
    min_selling_price: 6.0,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 1500,
    current_stock: 1400,
    low_stock_threshold: 250,
    barcode: '890123456706',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '44444444-4444-4444-4444-444444440007',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330004',
    category_name: 'PCBs & Custom Enclosures',
    name: 'Flame Retardant ABS Shell for 20W Mobile Charger',
    sku: 'ENC-20W-ABS',
    hsn_code: '85049090',
    description: 'UL94-V0 Fireproof White ABS Ultrasonic Weldable Enclosure with Brass Pins',
    unit: 'PCS',
    item_type: 'raw_material',
    selling_price: 28.0,
    purchase_price: 14.5,
    last_purchase_price: 14.5,
    avg_cost_price: 14.5,
    min_selling_price: 20.0,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 800,
    current_stock: 800,
    low_stock_threshold: 150,
    barcode: '890123456707',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },

  // Manufactured Finished Goods
  {
    id: '44444444-4444-4444-4444-444444440010',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330005',
    category_name: 'Manufactured Power Supplies (SMPS)',
    name: '12V 5A Industrial Metal SMPS Power Supply',
    sku: 'MAN-SMPS-12V5A',
    hsn_code: '85044090',
    description: 'Fully Assembled & Burn-in Tested Regulated SMPS Power Supply, Perforated Metal Cage, Short Circuit & Overload Protection',
    unit: 'PCS',
    item_type: 'finished_good',
    bom_id: 'bom-smps-12v5a',
    selling_price: 240.0,
    purchase_price: 95.0, // Represents Unit Production Cost
    last_purchase_price: 95.0,
    avg_cost_price: 95.0,
    min_selling_price: 160.0,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 0,
    current_stock: 45, // 50 manufactured, 5 sold
    low_stock_threshold: 15,
    barcode: '890123456710',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '44444444-4444-4444-4444-444444440011',
    business_id: DEFAULT_BUSINESS.id,
    category_id: '33333333-3333-3333-3333-333333330006',
    category_name: 'Manufactured Fast Chargers',
    name: '20W USB-C PD Fast Mobile Charger Complete Unit',
    sku: 'MAN-CHG-20W',
    hsn_code: '85044030',
    description: 'Assembled Dual Output 20W Power Delivery Fast Adapter, Compact White Housing, BIS Approved Design',
    unit: 'PCS',
    item_type: 'finished_good',
    bom_id: 'bom-charger-20w',
    selling_price: 149.0,
    purchase_price: 52.0, // Represents Unit Production Cost
    last_purchase_price: 52.0,
    avg_cost_price: 52.0,
    min_selling_price: 85.0,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 80,
    current_stock: 80,
    low_stock_threshold: 20,
    barcode: '890123456711',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const DEFAULT_BOMS: BOM[] = [
  {
    id: 'bom-smps-12v5a',
    business_id: DEFAULT_BUSINESS.id,
    product_id: '44444444-4444-4444-4444-444444440010',
    product_name: '12V 5A Industrial Metal SMPS Power Supply',
    items: [
      {
        component_id: '44444444-4444-4444-4444-444444440005',
        component_name: '12V 5A Dual-Layer SMPS Blank Bare PCB (FR4)',
        quantity: 1,
        unit: 'PCS',
        unit_cost: 22.0,
        total_cost: 22.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440001',
        component_name: '1N4007 High Voltage Rectifier Diode (1000V 1A)',
        quantity: 4,
        unit: 'PCS',
        unit_cost: 0.85,
        total_cost: 3.4,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440003',
        component_name: '450V 47uF Low-ESR High-Temp Electrolytic Capacitor',
        quantity: 2,
        unit: 'PCS',
        unit_cost: 6.5,
        total_cost: 13.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440004',
        component_name: 'EE-19 High Frequency Flyback Ferrite Transformer',
        quantity: 1,
        unit: 'PCS',
        unit_cost: 18.0,
        total_cost: 18.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440006',
        component_name: '13003 NPN High Voltage Power Transistor (TO-126)',
        quantity: 2,
        unit: 'PCS',
        unit_cost: 4.2,
        total_cost: 8.4,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440002',
        component_name: '10k Ohm 1/4W Metal Film Resistor (1% Tolerance)',
        quantity: 6,
        unit: 'PCS',
        unit_cost: 0.35,
        total_cost: 2.1,
      },
    ],
    labor_cost: 20.0,
    other_cost: 8.1,
    total_cost: 95.0,
    notes: 'Standard production formula for 12V 5A Industrial Metal SMPS with 100% burn-in testing.',
    created_at: new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'bom-charger-20w',
    business_id: DEFAULT_BUSINESS.id,
    product_id: '44444444-4444-4444-4444-444444440011',
    product_name: '20W USB-C PD Fast Mobile Charger Complete Unit',
    items: [
      {
        component_id: '44444444-4444-4444-4444-444444440007',
        component_name: 'Flame Retardant ABS Shell for 20W Mobile Charger',
        quantity: 1,
        unit: 'PCS',
        unit_cost: 14.5,
        total_cost: 14.5,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440001',
        component_name: '1N4007 High Voltage Rectifier Diode (1000V 1A)',
        quantity: 4,
        unit: 'PCS',
        unit_cost: 0.85,
        total_cost: 3.4,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440003',
        component_name: '450V 47uF Low-ESR High-Temp Electrolytic Capacitor',
        quantity: 1,
        unit: 'PCS',
        unit_cost: 6.5,
        total_cost: 6.5,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440004',
        component_name: 'EE-19 High Frequency Flyback Ferrite Transformer',
        quantity: 1,
        unit: 'PCS',
        unit_cost: 18.0,
        total_cost: 18.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440002',
        component_name: '10k Ohm 1/4W Metal Film Resistor (1% Tolerance)',
        quantity: 4,
        unit: 'PCS',
        unit_cost: 0.35,
        total_cost: 1.4,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440006',
        component_name: '13003 NPN High Voltage Power Transistor (TO-126)',
        quantity: 1,
        unit: 'PCS',
        unit_cost: 4.2,
        total_cost: 4.2,
      },
    ],
    labor_cost: 2.5,
    other_cost: 1.5,
    total_cost: 52.0,
    notes: '20W Fast Wall Adapter assembly formula with automated soldering & potting.',
    created_at: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const DEFAULT_PRODUCTION_RUNS: ProductionRun[] = [
  {
    id: 'prod-run-0001',
    business_id: DEFAULT_BUSINESS.id,
    product_id: '44444444-4444-4444-4444-444444440010',
    product_name: '12V 5A Industrial Metal SMPS Power Supply',
    quantity_produced: 50,
    unit_cost: 95.0,
    total_cost: 4750.0,
    components_consumed: [
      {
        component_id: '44444444-4444-4444-4444-444444440005',
        component_name: '12V 5A Dual-Layer SMPS Blank Bare PCB (FR4)',
        quantity_consumed: 50,
        unit: 'PCS',
        unit_cost: 22.0,
        total_cost: 1100.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440001',
        component_name: '1N4007 High Voltage Rectifier Diode (1000V 1A)',
        quantity_consumed: 200,
        unit: 'PCS',
        unit_cost: 0.85,
        total_cost: 170.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440003',
        component_name: '450V 47uF Low-ESR High-Temp Electrolytic Capacitor',
        quantity_consumed: 100,
        unit: 'PCS',
        unit_cost: 6.5,
        total_cost: 650.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440004',
        component_name: 'EE-19 High Frequency Flyback Ferrite Transformer',
        quantity_consumed: 50,
        unit: 'PCS',
        unit_cost: 18.0,
        total_cost: 900.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440006',
        component_name: '13003 NPN High Voltage Power Transistor (TO-126)',
        quantity_consumed: 100,
        unit: 'PCS',
        unit_cost: 4.2,
        total_cost: 420.0,
      },
      {
        component_id: '44444444-4444-4444-4444-444444440002',
        component_name: '10k Ohm 1/4W Metal Film Resistor (1% Tolerance)',
        quantity_consumed: 300,
        unit: 'PCS',
        unit_cost: 0.35,
        total_cost: 105.0,
      },
    ],
    labor_cost: 1000.0,
    other_cost: 405.0,
    production_date: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString().split('T')[0],
    batch_number: 'BATCH-2026-SMPS-01',
    notes: 'Batch #01 assembled & QC cleared. 100% burn-in and load test passed at 5A load.',
    created_at: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
  },
];

const DEFAULT_PARTIES: Party[] = [
  // Suppliers
  {
    id: '22222222-2222-2222-2222-222222220001',
    business_id: DEFAULT_BUSINESS.id,
    type: 'supplier',
    name: 'Pravin Shah',
    business_name: 'Ganesh Electronic Components Dist.',
    email: 'pravin@ganeshelectronics.in',
    phone: '+91 98250 33445',
    gstin: '24AAAPG1234H1Z9',
    pan: 'AAAPG1234H',
    address: 'Shop 108, Electronic Market, Ring Road',
    city: 'Surat',
    state: 'Gujarat',
    state_code: '24',
    pincode: '395002',
    country: 'India',
    credit_limit: 500000,
    opening_balance: 0,
    opening_balance_type: 'pay',
    current_balance: -24500,
    notes: 'Primary supplier for Diodes, Resistors, Transistors & Passive components',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '22222222-2222-2222-2222-222222220002',
    business_id: DEFAULT_BUSINESS.id,
    type: 'supplier',
    name: 'Sunil Mehta',
    business_name: 'Reliable PCB & Transformers Pvt Ltd',
    email: 'sales@reliablepcb.com',
    phone: '+91 99000 88776',
    gstin: '24AABCR5678J1Z4',
    pan: 'AABCR5678J',
    address: 'Phase 2, GIDC Industrial Estate, Manjusar',
    city: 'Vadodara',
    state: 'Gujarat',
    state_code: '24',
    pincode: '391775',
    country: 'India',
    credit_limit: 800000,
    opening_balance: 0,
    opening_balance_type: 'pay',
    current_balance: 0,
    notes: 'Supplier for Custom Transformers & Bare FR4 PCBs',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },

  // Customers
  {
    id: '22222222-2222-2222-2222-222222220003',
    business_id: DEFAULT_BUSINESS.id,
    type: 'customer',
    name: 'Kavita Joshi',
    business_name: 'Om Automation & Industrial Controls',
    email: 'purchase@omautomation.com',
    phone: '+91 98251 55667',
    gstin: '24AAAFO9012K1Z2',
    pan: 'AAAFO9012K',
    address: '401, Sapphire Arcade, GIDC Naroda',
    city: 'Ahmedabad',
    state: 'Gujarat',
    state_code: '24',
    pincode: '382330',
    country: 'India',
    credit_limit: 200000,
    opening_balance: 0,
    opening_balance_type: 'receive',
    current_balance: 1416,
    notes: 'OEM regular client purchasing 12V 5A Industrial SMPS in volume',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '22222222-2222-2222-2222-222222220004',
    business_id: DEFAULT_BUSINESS.id,
    type: 'customer',
    name: 'Deepak Sharma',
    business_name: 'Apex Mobile Accessories Dist.',
    email: 'deepak@apexmobile.in',
    phone: '+91 97123 44556',
    gstin: '27AAAPD3456L1Z1',
    pan: 'AAAPD3456L',
    address: 'Unit 12, Lamington Road Tech Hub',
    city: 'Mumbai',
    state: 'Maharashtra',
    state_code: '27',
    pincode: '400007',
    country: 'India',
    credit_limit: 300000,
    opening_balance: 0,
    opening_balance_type: 'receive',
    current_balance: 0,
    notes: 'Outstation distributor for 20W Fast Chargers',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const DEFAULT_INVOICES: Invoice[] = [
  {
    id: '55555555-5555-5555-5555-555555550001',
    business_id: DEFAULT_BUSINESS.id,
    party_id: '22222222-2222-2222-2222-222222220003',
    invoice_number: 'VC-26-00001',
    invoice_date: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString().split('T')[0],
    due_date: new Date(Date.now() + 27 * 24 * 3600 * 1000).toISOString().split('T')[0],
    status: 'partially_paid',
    party_name: 'Kavita Joshi',
    party_business_name: 'Om Automation & Industrial Controls',
    party_gstin: '24AAAFO9012K1Z2',
    party_phone: '+91 98251 55667',
    party_email: 'purchase@omautomation.com',
    party_address: '401, Sapphire Arcade, GIDC Naroda, Ahmedabad',
    party_state: 'Gujarat',
    party_state_code: '24',
    place_of_supply: 'Gujarat (24)',
    is_interstate: false,
    subtotal: 1200,
    discount_type: 'percentage',
    discount_value: 0,
    discount_amount: 0,
    taxable_amount: 1200,
    cgst_amount: 108.0,
    sgst_amount: 108.0,
    igst_amount: 0,
    cess_amount: 0,
    total_tax: 216.0,
    shipping_charges: 0,
    round_off: 0.0,
    grand_total: 1416,
    amount_paid: 0,
    balance_due: 1416,
    notes: 'Certified Tested SMPS units delivered with warranty card.',
    terms_conditions: DEFAULT_BUSINESS.default_terms_conditions,
    template_id: 'modern',
    items: [
      {
        product_id: '44444444-4444-4444-4444-444444440010',
        name: '12V 5A Industrial Metal SMPS Power Supply',
        description: 'Fully Assembled & Burn-in Tested Regulated SMPS Power Supply',
        hsn_code: '85044090',
        quantity: 5,
        unit: 'PCS',
        rate: 240.0,
        discount_percent: 0,
        taxable_amount: 1200,
        gst_rate: 18,
        cgst_amount: 108.0,
        sgst_amount: 108.0,
        igst_amount: 0,
        cess_amount: 0,
        total: 1416.0,
      },
    ],
    created_at: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const DEFAULT_PAYMENTS: Payment[] = [
  {
    id: '66666666-6666-6666-6666-666666660001',
    business_id: DEFAULT_BUSINESS.id,
    party_id: '22222222-2222-2222-2222-222222220001',
    party_name: 'Pravin Shah (Ganesh Electronic Components)',
    payment_number: 'PAY-0001',
    payment_date: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString().split('T')[0],
    amount: 10000,
    payment_method: 'bank_transfer',
    reference_number: 'NEFT/SBI/0987123',
    notes: 'Part payment against component procurement',
    created_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
  },
];

const DEFAULT_EXPENSES: Expense[] = [
  {
    id: '77777777-7777-7777-7777-777777770001',
    business_id: DEFAULT_BUSINESS.id,
    category_name: 'Factory Power & Utilities',
    title: 'GIDC Industrial Electricity & 3-Phase Power',
    amount: 14500,
    expense_date: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString().split('T')[0],
    payment_method: 'bank_transfer',
    reference_number: 'NEFT/MGVCL/987123',
    notes: 'Monthly power consumption for PCB soldering and testing stations',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const DEFAULT_PURCHASES: Purchase[] = [
  {
    id: '99999999-9999-9999-9999-999999990001',
    business_id: DEFAULT_BUSINESS.id,
    supplier_id: '22222222-2222-2222-2222-222222220001',
    supplier_name: 'Pravin Shah (Ganesh Electronic Components Dist.)',
    supplier_gstin: '24AAAPG1234H1Z9',
    bill_number: 'GEC-BILL-4091',
    bill_date: new Date(Date.now() - 12 * 24 * 3600 * 1000).toISOString().split('T')[0],
    due_date: new Date(Date.now() + 18 * 24 * 3600 * 1000).toISOString().split('T')[0],
    status: 'partially_paid',
    subtotal: 29250,
    total_tax: 5265,
    grand_total: 34515,
    amount_paid: 10000,
    balance_due: 24515,
    notes: 'Bulk reel procurement: 1N4007 diodes, 10k resistors, 450V electrolytic capacitors',
    items: [
      {
        product_id: '44444444-4444-4444-4444-444444440001',
        name: '1N4007 High Voltage Rectifier Diode (1000V 1A)',
        hsn_code: '85411000',
        quantity: 5000,
        unit: 'PCS',
        purchase_rate: 0.85,
        gst_rate: 18,
        tax_amount: 765,
        total: 5015,
      },
      {
        product_id: '44444444-4444-4444-4444-444444440002',
        name: '10k Ohm 1/4W Metal Film Resistor (1% Tolerance)',
        hsn_code: '85332100',
        quantity: 10000,
        unit: 'PCS',
        purchase_rate: 0.35,
        gst_rate: 18,
        tax_amount: 630,
        total: 4130,
      },
      {
        product_id: '44444444-4444-4444-4444-444444440003',
        name: '450V 47uF Low-ESR High-Temp Electrolytic Capacitor',
        hsn_code: '85322200',
        quantity: 1200,
        unit: 'PCS',
        purchase_rate: 6.5,
        gst_rate: 18,
        tax_amount: 1404,
        total: 9204,
      },
    ],
    created_at: new Date(Date.now() - 12 * 24 * 3600 * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const DEFAULT_NOTIFICATIONS: Notification[] = [
  {
    id: '88888888-8888-8888-8888-888888880001',
    business_id: DEFAULT_BUSINESS.id,
    title: 'Batch Production Complete',
    message: 'Batch BATCH-2026-SMPS-01: 50 units of 12V 5A SMPS successfully assembled & added to inventory.',
    type: 'success',
    link: '/manufacturing',
    is_read: false,
    created_at: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: '88888888-8888-8888-8888-888888880002',
    business_id: DEFAULT_BUSINESS.id,
    title: 'Component Low Stock Warning',
    message: '12V 5A Dual-Layer SMPS Blank Bare PCB has only 250 units remaining.',
    type: 'stock',
    link: '/products',
    is_read: false,
    created_at: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
  },
];

// Local Storage Helper with automatic seed fallback
class LocalStore {
  private get<T>(key: string, defaultVal: T): T {
    try {
      const item = localStorage.getItem(key);
      if (!item) return defaultVal;
      return JSON.parse(item);
    } catch {
      return defaultVal;
    }
  }

  private set<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('Storage write error:', e);
    }
  }

  initSeed(): void {
    const existingBusinesses = this.get<Business[]>(STORAGE_KEYS.BUSINESSES, []);
    const hasOldPhoneBusiness = existingBusinesses.some(
      (b) => b.name?.toLowerCase().includes('shree hari')
    );

    if (hasOldPhoneBusiness || !localStorage.getItem(STORAGE_KEYS.BUSINESSES)) {
      this.set(STORAGE_KEYS.PROFILES, [DEFAULT_USER]);
      this.set(STORAGE_KEYS.BUSINESSES, [DEFAULT_BUSINESS]);
      this.set(STORAGE_KEYS.BUSINESS_MEMBERS, [
        {
          id: '123',
          business_id: DEFAULT_BUSINESS.id,
          user_id: DEFAULT_USER.id,
          role: 'owner',
          created_at: new Date().toISOString(),
        },
      ]);
      this.set(STORAGE_KEYS.PARTIES, DEFAULT_PARTIES);
      this.set(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
      this.set(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
      this.set(STORAGE_KEYS.BOMS, DEFAULT_BOMS);
      this.set(STORAGE_KEYS.PRODUCTION_RUNS, DEFAULT_PRODUCTION_RUNS);
      this.set(STORAGE_KEYS.INVOICES, DEFAULT_INVOICES);
      this.set(STORAGE_KEYS.PAYMENTS, DEFAULT_PAYMENTS);
      this.set(STORAGE_KEYS.EXPENSES, DEFAULT_EXPENSES);
      this.set(STORAGE_KEYS.PURCHASES, DEFAULT_PURCHASES);
      this.set(STORAGE_KEYS.NOTIFICATIONS, DEFAULT_NOTIFICATIONS);
      this.set(STORAGE_KEYS.ACTIVE_BUSINESS_ID, DEFAULT_BUSINESS.id);
      this.set(STORAGE_KEYS.CURRENT_USER, DEFAULT_USER);
    } else {
      // Ensure BOMs and PRODUCTION_RUNS exist if other data was seeded earlier
      if (!localStorage.getItem(STORAGE_KEYS.BOMS)) {
        this.set(STORAGE_KEYS.BOMS, DEFAULT_BOMS);
      }
      if (!localStorage.getItem(STORAGE_KEYS.PRODUCTION_RUNS)) {
        this.set(STORAGE_KEYS.PRODUCTION_RUNS, DEFAULT_PRODUCTION_RUNS);
      }
    }
  }

  clearAllData(): void {
    Object.values(STORAGE_KEYS).forEach((key) => {
      localStorage.removeItem(key);
    });
  }

  // Profile & Auth
  getCurrentUser(): Profile {
    this.initSeed();
    return this.get<Profile>(STORAGE_KEYS.CURRENT_USER, DEFAULT_USER);
  }

  setCurrentUser(user: Profile): void {
    this.set(STORAGE_KEYS.CURRENT_USER, user);
  }

  // Businesses
  getBusinesses(ownerId?: string): Business[] {
    this.initSeed();
    const all = this.get<Business[]>(STORAGE_KEYS.BUSINESSES, [DEFAULT_BUSINESS]);
    if (!ownerId) return all;
    if (ownerId === DEFAULT_USER.id) {
      return all.filter((b) => b.owner_id === DEFAULT_USER.id || b.id === DEFAULT_BUSINESS.id);
    }
    // A real authenticated user gets all businesses where they are owner
    return all.filter((b) => b.owner_id === ownerId);
  }

  getBusinessById(id: string): Business | undefined {
    return this.get<Business[]>(STORAGE_KEYS.BUSINESSES, []).find((b) => b.id === id);
  }

  saveBusiness(business: Business): Business {
    const list = this.getBusinesses();
    const index = list.findIndex((b) => b.id === business.id);
    if (index >= 0) {
      list[index] = { ...business, updated_at: new Date().toISOString() };
    } else {
      list.push({ ...business, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    }
    this.set(STORAGE_KEYS.BUSINESSES, list);
    supabaseSync.syncBusiness(business);
    return business;
  }

  getActiveBusinessId(): string {
    this.initSeed();
    return this.get<string>(STORAGE_KEYS.ACTIVE_BUSINESS_ID, DEFAULT_BUSINESS.id);
  }

  setActiveBusinessId(id: string): void {
    this.set(STORAGE_KEYS.ACTIVE_BUSINESS_ID, id);
  }

  // Parties
  getParties(businessId: string): Party[] {
    this.initSeed();
    return this.get<Party[]>(STORAGE_KEYS.PARTIES, []).filter((p) => p.business_id === businessId && p.is_active !== false);
  }

  getPartyById(id: string): Party | undefined {
    return this.get<Party[]>(STORAGE_KEYS.PARTIES, []).find((p) => p.id === id);
  }

  saveParty(party: Party): Party {
    const list = this.get<Party[]>(STORAGE_KEYS.PARTIES, []);
    const index = list.findIndex((p) => p.id === party.id);
    if (index >= 0) {
      list[index] = { ...party, updated_at: new Date().toISOString() };
    } else {
      list.push({ ...party, id: party.id || crypto.randomUUID(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    }
    this.set(STORAGE_KEYS.PARTIES, list);
    supabaseSync.syncParty(party);
    this.logAudit(party.business_id, index >= 0 ? 'update_party' : 'create_party', 'party', party.id, { name: party.name });
    return party;
  }

  deleteParty(id: string): void {
    const list = this.get<Party[]>(STORAGE_KEYS.PARTIES, []);
    const filtered = list.map((p) => (p.id === id ? { ...p, is_active: false } : p));
    this.set(STORAGE_KEYS.PARTIES, filtered);
  }

  // Categories & Products
  getCategories(businessId: string): ProductCategory[] {
    this.initSeed();
    return this.get<ProductCategory[]>(STORAGE_KEYS.CATEGORIES, []).filter((c) => c.business_id === businessId);
  }

  saveCategory(category: ProductCategory): ProductCategory {
    const list = this.get<ProductCategory[]>(STORAGE_KEYS.CATEGORIES, []);
    const index = list.findIndex((c) => c.id === category.id);
    if (index >= 0) {
      list[index] = category;
    } else {
      list.push({ ...category, id: category.id || crypto.randomUUID(), created_at: new Date().toISOString() });
    }
    this.set(STORAGE_KEYS.CATEGORIES, list);
    return category;
  }

  getProducts(businessId: string): Product[] {
    this.initSeed();
    const products = this.get<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    let modified = false;
    const boms = this.get<BOM[]>(STORAGE_KEYS.BOMS, []);

    const txs = this.get<InventoryTransaction[]>(STORAGE_KEYS.INVENTORY_TX, []).filter((t) => t.business_id === businessId);

    products.forEach((p) => {
      if (!p.item_type) {
        const isFinished =
          boms.some((b) => b.product_id === p.id) ||
          p.category_name?.toLowerCase().includes('manufactured') ||
          p.name?.toLowerCase().includes('smps') ||
          p.name?.toLowerCase().includes('charger');
        p.item_type = isFinished ? 'finished_good' : 'raw_material';
        modified = true;
      }

      if (p.business_id === businessId) {
        const prodTxs = txs.filter((t) => t.product_id === p.id);
        if (prodTxs.length > 0) {
          const netMovement = prodTxs.reduce((sum, t) => sum + Number(t.quantity || 0), 0);
          const expectedStock = Math.max(0, Number(p.opening_stock || 0) + netMovement);
          if (expectedStock !== Number(p.current_stock)) {
            p.current_stock = expectedStock;
            modified = true;
            supabaseSync.syncProduct(p);
          }
        }
      }
    });

    if (modified) {
      this.set(STORAGE_KEYS.PRODUCTS, products);
    }

    return products.filter((p) => p.business_id === businessId && p.is_active !== false);
  }

  getProductById(id: string): Product | undefined {
    const prod = this.get<Product[]>(STORAGE_KEYS.PRODUCTS, []).find((p) => p.id === id);
    if (prod && !prod.item_type) {
      const boms = this.get<BOM[]>(STORAGE_KEYS.BOMS, []);
      const isFinished =
        boms.some((b) => b.product_id === prod.id) ||
        prod.category_name?.toLowerCase().includes('manufactured') ||
        prod.name?.toLowerCase().includes('smps') ||
        prod.name?.toLowerCase().includes('charger');
      prod.item_type = isFinished ? 'finished_good' : 'raw_material';
    }
    return prod;
  }

  saveProduct(product: Product): Product {
    const list = this.get<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    const index = list.findIndex((p) => p.id === product.id);
    const updated: Product = {
      ...product,
      id: product.id || crypto.randomUUID(),
      item_type: product.item_type || 'raw_material',
      updated_at: new Date().toISOString(),
      created_at: product.created_at || new Date().toISOString(),
    };
    if (index >= 0) {
      list[index] = updated;
    } else {
      list.push(updated);
    }
    this.set(STORAGE_KEYS.PRODUCTS, list);
    supabaseSync.syncProduct(updated);
    this.logAudit(product.business_id, index >= 0 ? 'update_product' : 'create_product', 'product', updated.id, { name: product.name });
    return updated;
  }

  deleteProduct(id: string): void {
    const list = this.get<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    const updated = list.map((p) => (p.id === id ? { ...p, is_active: false } : p));
    this.set(STORAGE_KEYS.PRODUCTS, updated);
  }

  // Stock Adjustment
  adjustStock(businessId: string, productId: string, qtyChange: number, type: InventoryTransactionType, notes: string): void {
    const products = this.get<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      prod.current_stock = Math.max(0, Number(prod.current_stock || 0) + Number(qtyChange));
      this.set(STORAGE_KEYS.PRODUCTS, products);
      supabaseSync.syncProduct(prod);

      // Record transaction
      const txs = this.get<InventoryTransaction[]>(STORAGE_KEYS.INVENTORY_TX, []);
      txs.unshift({
        id: crypto.randomUUID(),
        business_id: businessId,
        product_id: productId,
        product_name: prod.name,
        transaction_type: type,
        quantity: qtyChange,
        unit_price: prod.purchase_price || prod.selling_price,
        notes,
        created_at: new Date().toISOString(),
      });
      this.set(STORAGE_KEYS.INVENTORY_TX, txs);
    }
  }

  getInventoryTransactions(businessId: string, productId?: string): InventoryTransaction[] {
    const txs = this.get<InventoryTransaction[]>(STORAGE_KEYS.INVENTORY_TX, []);
    return txs.filter((t) => t.business_id === businessId && (!productId || t.product_id === productId));
  }

  getProductMovementHistory(businessId: string, productId: string): ProductMovementHistoryItem[] {
    const prod = this.getProductById(productId);
    if (!prod) return [];

    const txs = this.getInventoryTransactions(businessId, productId);
    const purchases = this.getPurchases(businessId);
    const invoices = this.getInvoices(businessId);
    const runs = this.getProductionRuns(businessId);

    const historyItems: ProductMovementHistoryItem[] = [];
    const matchedPurchaseBillNumbers = new Set<string>();
    const matchedInvoiceNumbers = new Set<string>();
    const matchedRunIds = new Set<string>();

    // 1. Process explicit inventory transactions
    for (const tx of txs) {
      let typeLabel = 'Stock Movement';
      let partyName: string | undefined;
      let referenceNumber: string | undefined;
      let rate = tx.unit_price;
      let txDate = tx.created_at;

      if (tx.transaction_type === 'purchase') {
        typeLabel = 'Supplier Purchase Inward';
        const match = purchases.find((p) => p.id === tx.reference_id || (tx.notes && tx.notes.includes(p.bill_number)));
        if (match) {
          partyName = match.supplier_name;
          referenceNumber = match.bill_number;
          matchedPurchaseBillNumbers.add(match.bill_number);
          if (match.bill_date) txDate = `${match.bill_date}T10:00:00.000Z`;
          const item = match.items.find((it) => it.product_id === productId || it.name.toLowerCase() === prod.name.toLowerCase());
          if (item) rate = item.purchase_rate;
        }
      } else if (tx.transaction_type === 'sale') {
        typeLabel = 'Customer Sales Outward';
        const match = invoices.find((i) => tx.notes && tx.notes.includes(i.invoice_number));
        if (match) {
          partyName = match.party_name;
          referenceNumber = match.invoice_number;
          matchedInvoiceNumbers.add(match.invoice_number);
          if (match.invoice_date) txDate = `${match.invoice_date}T10:00:00.000Z`;
          const item = match.items.find((it) => it.product_id === productId || it.name.toLowerCase() === prod.name.toLowerCase());
          if (item) rate = item.rate;
        }
      } else if (tx.transaction_type === 'manufacturing_consumption') {
        typeLabel = 'Consumed in Manufacturing';
        const match = runs.find((r) => tx.notes && ((r.batch_number && tx.notes.includes(r.batch_number)) || tx.notes.includes(r.id)));
        if (match) {
          partyName = `For ${match.product_name} (${match.quantity_produced} units)`;
          referenceNumber = match.batch_number || match.id.slice(0, 8);
          matchedRunIds.add(match.id);
          if (match.production_date) txDate = `${match.production_date}T10:00:00.000Z`;
        }
      } else if (tx.transaction_type === 'manufacturing_production') {
        typeLabel = 'Manufactured Output (Assembly)';
        const match = runs.find((r) => tx.notes && ((r.batch_number && tx.notes.includes(r.batch_number)) || tx.notes.includes(r.id)));
        if (match) {
          partyName = `Produced ${match.quantity_produced} units`;
          referenceNumber = match.batch_number || match.id.slice(0, 8);
          matchedRunIds.add(match.id);
          rate = match.unit_cost;
          if (match.production_date) txDate = `${match.production_date}T10:00:00.000Z`;
        }
      } else if (tx.transaction_type === 'adjustment_in') {
        typeLabel = 'Stock Adjustment (+In)';
      } else if (tx.transaction_type === 'adjustment_out') {
        typeLabel = 'Stock Adjustment (-Out)';
      } else if (tx.transaction_type === 'sales_return') {
        typeLabel = 'Customer Return (+In)';
      } else if (tx.transaction_type === 'purchase_return') {
        typeLabel = 'Supplier Return (-Out)';
      } else if (tx.transaction_type === 'manual_update') {
        typeLabel = 'Manual Correction';
      }

      historyItems.push({
        id: tx.id,
        date: txDate,
        type: tx.transaction_type,
        typeLabel,
        quantity: tx.quantity,
        unit: prod.unit,
        rate,
        partyName,
        referenceNumber,
        notes: tx.notes,
        balanceAfter: 0,
      });
    }

    // 2. Cross-check purchases for any inward line item not already recorded in txs
    for (const p of purchases) {
      if (matchedPurchaseBillNumbers.has(p.bill_number)) continue;
      for (const item of p.items) {
        if (item.product_id === productId || (item.name && item.name.toLowerCase() === prod.name.toLowerCase())) {
          historyItems.push({
            id: `pur-${p.id}-${item.product_id || item.name}`,
            date: p.bill_date ? `${p.bill_date}T10:00:00.000Z` : p.created_at,
            type: 'purchase',
            typeLabel: 'Supplier Purchase Inward',
            quantity: item.quantity,
            unit: item.unit || prod.unit,
            rate: item.purchase_rate,
            partyName: p.supplier_name,
            referenceNumber: p.bill_number,
            notes: `Purchased from ${p.supplier_name} (Bill #${p.bill_number})`,
            balanceAfter: 0,
          });
        }
      }
    }

    // 3. Cross-check invoices for any sales line item not already recorded in txs
    for (const inv of invoices) {
      if (matchedInvoiceNumbers.has(inv.invoice_number)) continue;
      for (const item of inv.items) {
        if (item.product_id === productId || (item.name && item.name.toLowerCase() === prod.name.toLowerCase())) {
          historyItems.push({
            id: `inv-${inv.id}-${item.product_id || item.name}`,
            date: inv.invoice_date ? `${inv.invoice_date}T10:00:00.000Z` : inv.created_at,
            type: 'sale',
            typeLabel: 'Customer Sales Outward',
            quantity: -item.quantity,
            unit: item.unit || prod.unit,
            rate: item.rate,
            partyName: inv.party_name,
            referenceNumber: inv.invoice_number,
            notes: `Sold to ${inv.party_name} (Invoice #${inv.invoice_number})`,
            balanceAfter: 0,
          });
        }
      }
    }

    // 4. Cross-check production runs for any assembly/consumption not already recorded in txs
    for (const r of runs) {
      if (matchedRunIds.has(r.id)) continue;
      if (r.product_id === productId) {
        historyItems.push({
          id: `run-out-${r.id}`,
          date: r.production_date ? `${r.production_date}T10:00:00.000Z` : r.created_at,
          type: 'manufacturing_production',
          typeLabel: 'Manufactured Output (Assembly)',
          quantity: r.quantity_produced,
          unit: prod.unit,
          rate: r.unit_cost,
          partyName: `Produced ${r.quantity_produced} units`,
          referenceNumber: r.batch_number || r.id.slice(0, 8),
          notes: `Manufactured ${r.quantity_produced} units (Batch: ${r.batch_number || r.id})`,
          balanceAfter: 0,
        });
      }
      for (const c of r.components_consumed) {
        if (c.component_id === productId || (c.component_name && c.component_name.toLowerCase() === prod.name.toLowerCase())) {
          historyItems.push({
            id: `run-in-${r.id}-${c.component_id}`,
            date: r.production_date ? `${r.production_date}T10:00:00.000Z` : r.created_at,
            type: 'manufacturing_consumption',
            typeLabel: 'Consumed in Manufacturing',
            quantity: -c.quantity_consumed,
            unit: c.unit || prod.unit,
            rate: c.unit_cost,
            partyName: `For ${r.product_name} (${r.quantity_produced} units)`,
            referenceNumber: r.batch_number || r.id.slice(0, 8),
            notes: `Assembly batch ${r.batch_number || r.id} for ${r.quantity_produced}x ${r.product_name}`,
            balanceAfter: 0,
          });
        }
      }
    }

    // 5. Initial Opening Stock (if opening_stock > 0)
    if (prod.opening_stock > 0) {
      historyItems.push({
        id: `open-${prod.id}`,
        date: prod.created_at || '2026-01-01T00:00:00.000Z',
        type: 'opening_stock',
        typeLabel: 'Initial Opening Stock',
        quantity: prod.opening_stock,
        unit: prod.unit,
        rate: prod.purchase_price || prod.avg_cost_price,
        notes: 'Initial opening stock balance at creation',
        balanceAfter: 0,
      });
    }

    // 6. Chronological Sort (Oldest first) to compute running balance
    historyItems.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let runningBal = 0;
    for (const item of historyItems) {
      runningBal += item.quantity;
      item.balanceAfter = Math.max(0, runningBal);
    }

    // Return newest first for ledger presentation
    return historyItems.reverse();
  }

  // Invoices
  getInvoices(businessId: string): Invoice[] {
    this.initSeed();
    return this.get<Invoice[]>(STORAGE_KEYS.INVOICES, []).filter((i) => i.business_id === businessId);
  }

  getInvoiceById(id: string): Invoice | undefined {
    return this.get<Invoice[]>(STORAGE_KEYS.INVOICES, []).find((i) => i.id === id);
  }

  getNextInvoiceNumber(businessId: string): string {
    const business = this.getBusinessById(businessId) || DEFAULT_BUSINESS;
    const prefix = business.invoice_prefix || 'INV';
    const nextSeq = (business.current_invoice_sequence || 0) + 1;
    return `${prefix}-${String(nextSeq).padStart(5, '0')}`;
  }

  saveInvoice(invoice: Invoice): Invoice {
    const list = this.get<Invoice[]>(STORAGE_KEYS.INVOICES, []);
    const index = list.findIndex((i) => i.id === invoice.id);
    const updated = {
      ...invoice,
      id: invoice.id || crypto.randomUUID(),
      updated_at: new Date().toISOString(),
      created_at: invoice.created_at || new Date().toISOString(),
    };

    if (index >= 0) {
      list[index] = updated;
    } else {
      list.unshift(updated);
      // Increment business sequence
      const business = this.getBusinessById(invoice.business_id);
      if (business) {
        business.current_invoice_sequence = (business.current_invoice_sequence || 0) + 1;
        this.saveBusiness(business);
      }

      // Update party current balance
      const party = this.getPartyById(invoice.party_id);
      if (party) {
        party.current_balance = (party.current_balance || 0) + invoice.balance_due;
        this.saveParty(party);
      }

      // Decrement inventory stock
      invoice.items.forEach((item) => {
        if (item.product_id) {
          this.adjustStock(invoice.business_id, item.product_id, -item.quantity, 'sale', `Invoice ${invoice.invoice_number}`);
        }
      });
    }

    this.set(STORAGE_KEYS.INVOICES, list);
    supabaseSync.syncInvoice(updated);
    this.logAudit(invoice.business_id, index >= 0 ? 'update_invoice' : 'create_invoice', 'invoice', updated.id, {
      invoice_number: invoice.invoice_number,
      grand_total: invoice.grand_total,
    });
    return updated;
  }

  updateInvoiceStatus(id: string, status: Invoice['status']): void {
    const list = this.get<Invoice[]>(STORAGE_KEYS.INVOICES, []);
    const inv = list.find((i) => i.id === id);
    if (inv) {
      inv.status = status;
      inv.updated_at = new Date().toISOString();
      this.set(STORAGE_KEYS.INVOICES, list);
      supabaseSync.syncInvoice(inv);
      this.logAudit(inv.business_id, 'update_invoice_status', 'invoice', inv.id, {
        status,
      });
    }
  }

  toggleInvoicePaymentStatus(id: string, targetStatus?: 'paid' | 'unpaid'): Invoice | undefined {
    const list = this.get<Invoice[]>(STORAGE_KEYS.INVOICES, []);
    const inv = list.find((i) => i.id === id);
    if (!inv) return undefined;

    const shouldMarkPaid = targetStatus ? targetStatus === 'paid' : inv.status !== 'paid';

    if (shouldMarkPaid) {
      const remaining = inv.balance_due;
      inv.amount_paid = inv.grand_total;
      inv.balance_due = 0;
      inv.status = 'paid';
      inv.updated_at = new Date().toISOString();

      if (remaining > 0) {
        // Customer paid the remaining balance
        if (inv.party_id) {
          const party = this.getPartyById(inv.party_id);
          if (party) {
            party.current_balance = (party.current_balance || 0) - remaining;
            this.saveParty(party);
          }
        }

        // Record a payment entry for bookkeeping
        const payments = this.get<Payment[]>(STORAGE_KEYS.PAYMENTS, []);
        const receiptNumber = `REC-${String(payments.length + 1).padStart(4, '0')}`;
        const paymentRecord: Payment = {
          id: crypto.randomUUID(),
          business_id: inv.business_id,
          party_id: inv.party_id,
          party_name: inv.party_name,
          invoice_id: inv.id,
          invoice_number: inv.invoice_number,
          payment_number: receiptNumber,
          amount: remaining,
          payment_date: new Date().toISOString().split('T')[0],
          payment_method: 'cash',
          reference_number: `MANUAL-${inv.invoice_number}`,
          notes: 'Marked as paid manually',
          created_at: new Date().toISOString(),
        };
        payments.unshift(paymentRecord);
        this.set(STORAGE_KEYS.PAYMENTS, payments);
        supabaseSync.syncPayment(paymentRecord);
      }
    } else {
      const previouslyPaid = inv.amount_paid || 0;
      inv.amount_paid = 0;
      inv.balance_due = inv.grand_total;
      inv.status = 'sent';
      inv.updated_at = new Date().toISOString();

      if (previouslyPaid > 0) {
        // Restore party balance owed
        if (inv.party_id) {
          const party = this.getPartyById(inv.party_id);
          if (party) {
            party.current_balance = (party.current_balance || 0) + previouslyPaid;
            this.saveParty(party);
          }
        }

        // Remove payments associated with this invoice to maintain consistency
        let payments = this.get<Payment[]>(STORAGE_KEYS.PAYMENTS, []);
        payments = payments.filter((p) => p.invoice_id !== inv.id);
        this.set(STORAGE_KEYS.PAYMENTS, payments);
      }
    }

    this.set(STORAGE_KEYS.INVOICES, list);
    supabaseSync.syncInvoice(inv);
    this.logAudit(inv.business_id, 'update_invoice', 'invoice', inv.id, {
      status: inv.status,
      amount_paid: inv.amount_paid,
      balance_due: inv.balance_due,
      manually_toggled: true,
    });

    return inv;
  }

  // Quotations
  getQuotations(businessId: string): Quotation[] {
    this.initSeed();
    return this.get<Quotation[]>(STORAGE_KEYS.QUOTATIONS, []).filter((q) => q.business_id === businessId);
  }

  getQuotationById(id: string): Quotation | undefined {
    return this.get<Quotation[]>(STORAGE_KEYS.QUOTATIONS, []).find((q) => q.id === id);
  }

  getNextQuotationNumber(businessId: string): string {
    const business = this.getBusinessById(businessId) || DEFAULT_BUSINESS;
    const prefix = business.quotation_prefix || 'QTN';
    const list = this.getQuotations(businessId);
    const nextSeq = list.length + 1;
    return `${prefix}-${String(nextSeq).padStart(5, '0')}`;
  }

  saveQuotation(quotation: Quotation): Quotation {
    const list = this.get<Quotation[]>(STORAGE_KEYS.QUOTATIONS, []);
    const index = list.findIndex((q) => q.id === quotation.id);
    const updated = {
      ...quotation,
      id: quotation.id || crypto.randomUUID(),
      updated_at: new Date().toISOString(),
      created_at: quotation.created_at || new Date().toISOString(),
    };
    if (index >= 0) {
      list[index] = updated;
    } else {
      list.unshift(updated);
    }
    this.set(STORAGE_KEYS.QUOTATIONS, list);
    return updated;
  }

  // Payments
  getPayments(businessId: string): Payment[] {
    this.initSeed();
    const rawList = this.get<Payment[]>(STORAGE_KEYS.PAYMENTS, []).filter((p) => p.business_id === businessId);
    const parties = this.getParties(businessId);
    const partyMap = new Map(parties.map((p) => [p.id, p]));

    return rawList.map((p) => {
      let payment_type = p.payment_type;
      let from_party_id = p.from_party_id || p.party_id;
      let from_party_name = p.from_party_name;
      let to_party_id = p.to_party_id;
      let to_party_name = p.to_party_name;
      let party_name = p.party_name;
      let notes = p.notes || '';

      // Check notes for transfer metadata if not already marked as party_to_party
      if (notes && typeof notes === 'string') {
        const jsonMatch = notes.match(/\[TRANSFER_DATA:(.*?)\]/);
        if (jsonMatch && jsonMatch[1]) {
          try {
            const meta = JSON.parse(jsonMatch[1]);
            payment_type = 'party_to_party';
            from_party_id = meta.from_party_id || from_party_id;
            from_party_name = meta.from_party_name || from_party_name;
            to_party_id = meta.to_party_id || to_party_id;
            to_party_name = meta.to_party_name || to_party_name;
            party_name = meta.party_name || party_name;
          } catch {}
        }

        if (payment_type !== 'party_to_party' && notes.includes('Transfer:')) {
          const legacyMatch = notes.match(/\[Transfer:\s*(.*?)\s*➔\s*(.*?)\]/);
          if (legacyMatch) {
            payment_type = 'party_to_party';
            if (!from_party_name) from_party_name = legacyMatch[1].trim();
            if (!to_party_name) to_party_name = legacyMatch[2].trim();
          }
        }
      }

      if (!payment_type) {
        if (to_party_id || (from_party_name && to_party_name) || (notes && notes.toLowerCase().includes('transfer'))) {
          payment_type = 'party_to_party';
        } else {
          payment_type = 'party_to_business';
        }
      }

      // Populate names from partyMap
      if (from_party_id && !from_party_name) {
        from_party_name = partyMap.get(from_party_id)?.name;
      }
      if (to_party_id && !to_party_name) {
        to_party_name = partyMap.get(to_party_id)?.name;
      }

      if (payment_type === 'party_to_party') {
        if (!party_name || party_name === 'Direct Customer' || party_name === 'Customer') {
          party_name = `${from_party_name || 'Party 1'} ➔ ${to_party_name || 'Party 2'}`;
        }
      } else {
        if (!party_name || party_name === 'Direct Customer') {
          party_name = (p.party_id && partyMap.get(p.party_id)?.name) || party_name || 'Direct Customer';
        }
      }

      const cleanNotes = notes
        .replace(/\[TRANSFER_DATA:.*?\]\s*/g, '')
        .replace(/\[Transfer:.*?\]\s*/g, '')
        .trim();

      return {
        ...p,
        payment_type,
        party_name,
        from_party_id,
        from_party_name,
        to_party_id,
        to_party_name,
        notes: cleanNotes || undefined,
      };
    });
  }

  recordPayment(payment: Payment): Payment {
    const list = this.get<Payment[]>(STORAGE_KEYS.PAYMENTS, []);
    const updated = {
      ...payment,
      id: payment.id || crypto.randomUUID(),
      payment_number: payment.payment_number || `REC-${String(list.length + 1).padStart(4, '0')}`,
      created_at: new Date().toISOString(),
    };
    list.unshift(updated);
    this.set(STORAGE_KEYS.PAYMENTS, list);

    // Handle Party-to-Party Cross-Transfer
    if (payment.payment_type === 'party_to_party') {
      const fromPartyId = payment.from_party_id || payment.party_id;
      const toPartyId = payment.to_party_id;

      if (fromPartyId) {
        const fromParty = this.getPartyById(fromPartyId);
        if (fromParty) {
          fromParty.current_balance = (fromParty.current_balance || 0) - Number(payment.amount);
          this.saveParty(fromParty);
        }
      }

      if (toPartyId) {
        const toParty = this.getPartyById(toPartyId);
        if (toParty) {
          toParty.current_balance = (toParty.current_balance || 0) - Number(payment.amount);
          this.saveParty(toParty);
        }
      }

      this.addNotification({
        id: crypto.randomUUID(),
        business_id: payment.business_id,
        title: 'Party Transfer Recorded',
        message: `₹ ${payment.amount.toLocaleString('en-IN')} transferred from ${payment.from_party_name || 'Party 1'} to ${payment.to_party_name || 'Party 2'}`,
        type: 'payment',
        link: '/payments',
        is_read: false,
        created_at: new Date().toISOString(),
      });

      this.logAudit(payment.business_id, 'party_transfer', 'payment', updated.id, {
        amount: payment.amount,
        from_party: payment.from_party_name,
        to_party: payment.to_party_name,
        method: payment.payment_method,
      });

      supabaseSync.syncPayment(updated);
      return updated;
    }

    // Standard Party to Business Payment
    // If linked to an invoice, update invoice paid amount & balance
    if (payment.invoice_id) {
      const invoices = this.get<Invoice[]>(STORAGE_KEYS.INVOICES, []);
      const inv = invoices.find((i) => i.id === payment.invoice_id);
      if (inv) {
        inv.amount_paid = (inv.amount_paid || 0) + Number(payment.amount);
        inv.balance_due = Math.max(0, inv.grand_total - inv.amount_paid);
        if (inv.balance_due === 0) {
          inv.status = 'paid';
        } else if (inv.amount_paid > 0) {
          inv.status = 'partially_paid';
        }
        this.set(STORAGE_KEYS.INVOICES, invoices);
      }
    }

    // Update party balance
    if (payment.party_id) {
      const party = this.getPartyById(payment.party_id);
      if (party) {
        // If current balance is negative (business owes money to supplier / payable), paying them settles it towards 0 (+ amount)
        // If current balance is positive (customer owes money to business / receivable), receiving payment settles it towards 0 (- amount)
        if ((party.current_balance || 0) < 0) {
          party.current_balance = (party.current_balance || 0) + Number(payment.amount);
        } else {
          party.current_balance = (party.current_balance || 0) - Number(payment.amount);
        }
        this.saveParty(party);
      }
    }

    // Add Notification
    this.addNotification({
      id: crypto.randomUUID(),
      business_id: payment.business_id,
      title: 'Payment Recorded',
      message: `₹ ${payment.amount.toLocaleString('en-IN')} recorded via ${payment.payment_method.toUpperCase()}`,
      type: 'payment',
      link: payment.invoice_id ? `/invoices/${payment.invoice_id}` : '/payments',
      is_read: false,
      created_at: new Date().toISOString(),
    });

    this.logAudit(payment.business_id, 'record_payment', 'payment', updated.id, {
      amount: payment.amount,
      method: payment.payment_method,
    });

    supabaseSync.syncPayment(updated);
    return updated;
  }

  // Expenses
  getExpenses(businessId: string): Expense[] {
    this.initSeed();
    return this.get<Expense[]>(STORAGE_KEYS.EXPENSES, []).filter((e) => e.business_id === businessId);
  }

  saveExpense(expense: Expense): Expense {
    const list = this.get<Expense[]>(STORAGE_KEYS.EXPENSES, []);
    const index = list.findIndex((e) => e.id === expense.id);
    const updated = {
      ...expense,
      id: expense.id || crypto.randomUUID(),
      created_at: expense.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (index >= 0) {
      list[index] = updated;
    } else {
      list.unshift(updated);
    }
    this.set(STORAGE_KEYS.EXPENSES, list);
    supabaseSync.syncExpense(updated);
    return updated;
  }

  deleteExpense(id: string): void {
    const list = this.get<Expense[]>(STORAGE_KEYS.EXPENSES, []);
    this.set(STORAGE_KEYS.EXPENSES, list.filter((e) => e.id !== id));
  }

  // Bill of Materials (BOM)
  getBOMs(businessId: string): BOM[] {
    this.initSeed();
    const boms = this.get<BOM[]>(STORAGE_KEYS.BOMS, []);
    return boms.filter((b) => b.business_id === businessId);
  }

  getBOMById(id: string): BOM | undefined {
    this.initSeed();
    return this.get<BOM[]>(STORAGE_KEYS.BOMS, []).find((b) => b.id === id);
  }

  getBOMByProductId(productId: string): BOM | undefined {
    this.initSeed();
    return this.get<BOM[]>(STORAGE_KEYS.BOMS, []).find((b) => b.product_id === productId);
  }

  saveBOM(bom: BOM): BOM {
    const list = this.get<BOM[]>(STORAGE_KEYS.BOMS, []);
    const index = list.findIndex((b) => b.id === bom.id);
    const updated: BOM = {
      ...bom,
      id: bom.id || crypto.randomUUID(),
      created_at: bom.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (index >= 0) {
      list[index] = updated;
    } else {
      list.push(updated);
    }
    this.set(STORAGE_KEYS.BOMS, list);

    // Link BOM to finished good product and update its unit cost
    const product = this.getProductById(bom.product_id);
    if (product) {
      product.bom_id = updated.id;
      product.purchase_price = updated.total_cost;
      product.avg_cost_price = updated.total_cost;
      this.saveProduct(product);
    }

    this.logAudit(bom.business_id, index >= 0 ? 'update_bom' : 'create_bom', 'bom', updated.id, {
      product_name: bom.product_name,
      total_cost: bom.total_cost,
    });
    return updated;
  }

  deleteBOM(id: string): void {
    const list = this.get<BOM[]>(STORAGE_KEYS.BOMS, []);
    const bom = list.find((b) => b.id === id);
    if (bom) {
      const product = this.getProductById(bom.product_id);
      if (product && product.bom_id === id) {
        delete product.bom_id;
        this.saveProduct(product);
      }
    }
    this.set(STORAGE_KEYS.BOMS, list.filter((b) => b.id !== id));
  }

  // Production Runs / Batch Assembly
  getProductionRuns(businessId: string): ProductionRun[] {
    this.initSeed();
    const runs = this.get<ProductionRun[]>(STORAGE_KEYS.PRODUCTION_RUNS, []);
    return runs.filter((r) => r.business_id === businessId);
  }

  recordProductionRun(run: ProductionRun): { success: boolean; run?: ProductionRun; error?: string } {
    const runs = this.get<ProductionRun[]>(STORAGE_KEYS.PRODUCTION_RUNS, []);
    const products = this.get<Product[]>(STORAGE_KEYS.PRODUCTS, []);

    // 1. Verify component stock sufficiency
    for (const comp of run.components_consumed) {
      const prod = products.find((p) => p.id === comp.component_id);
      if (!prod) {
        return { success: false, error: `Component "${comp.component_name}" not found in inventory.` };
      }
      if ((prod.current_stock || 0) < comp.quantity_consumed) {
        return {
          success: false,
          error: `Insufficient stock for "${comp.component_name}". Required: ${comp.quantity_consumed} ${comp.unit}, Available: ${prod.current_stock} ${comp.unit}.`,
        };
      }
    }

    // 2. Atomically deduct consumed raw materials
    for (const comp of run.components_consumed) {
      this.adjustStock(
        run.business_id,
        comp.component_id,
        -comp.quantity_consumed,
        'manufacturing_consumption',
        `Assembly batch ${run.batch_number || run.id} for ${run.quantity_produced}x ${run.product_name}`
      );
    }

    // 3. Atomically add manufactured finished goods
    this.adjustStock(
      run.business_id,
      run.product_id,
      run.quantity_produced,
      'manufacturing_production',
      `Manufactured ${run.quantity_produced} units (Batch: ${run.batch_number || run.id})`
    );

    // 4. Update Finished Good's Weighted Average Cost
    const finishedProduct = this.getProductById(run.product_id);
    if (finishedProduct) {
      const oldStock = Math.max(0, (finishedProduct.current_stock || 0) - run.quantity_produced);
      const oldCost = Number(finishedProduct.avg_cost_price) || Number(finishedProduct.purchase_price) || run.unit_cost;
      const newQty = run.quantity_produced;
      const newCost = run.unit_cost;
      const totalStock = oldStock + newQty;

      const newWac = totalStock > 0 ? ((oldStock * oldCost) + (newQty * newCost)) / totalStock : newCost;
      finishedProduct.avg_cost_price = Math.round(newWac * 100) / 100;
      finishedProduct.purchase_price = run.unit_cost;
      this.saveProduct(finishedProduct);
    }

    // 5. Save the production run record
    const createdRun: ProductionRun = {
      ...run,
      id: run.id || crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    runs.unshift(createdRun);
    this.set(STORAGE_KEYS.PRODUCTION_RUNS, runs);

    // 6. Audit Log & System Notification
    this.logAudit(run.business_id, 'record_production_run', 'production_run', createdRun.id, {
      product_name: run.product_name,
      quantity_produced: run.quantity_produced,
      batch_number: run.batch_number,
      total_cost: run.total_cost,
    });

    this.addNotification({
      id: crypto.randomUUID(),
      business_id: run.business_id,
      title: 'Batch Assembly Completed',
      message: `Batch ${run.batch_number || 'New'}: Successfully manufactured ${run.quantity_produced} units of ${run.product_name}.`,
      type: 'success',
      link: '/manufacturing',
      is_read: false,
      created_at: new Date().toISOString(),
    });

    return { success: true, run: createdRun };
  }

  // Purchases
  getPurchases(businessId: string): Purchase[] {
    this.initSeed();
    const purchases = this.get<Purchase[]>(STORAGE_KEYS.PURCHASES, []);
    if (purchases.length === 0 && businessId === DEFAULT_BUSINESS.id) {
      this.set(STORAGE_KEYS.PURCHASES, DEFAULT_PURCHASES);
      return DEFAULT_PURCHASES.filter((p) => p.business_id === businessId);
    }
    return purchases.filter((p) => p.business_id === businessId);
  }

  savePurchase(purchase: Purchase): Purchase {
    const list = this.get<Purchase[]>(STORAGE_KEYS.PURCHASES, []);
    const index = list.findIndex((p) => p.id === purchase.id);
    const updated = {
      ...purchase,
      id: purchase.id || crypto.randomUUID(),
      created_at: purchase.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (index >= 0) {
      list[index] = updated;
    } else {
      list.unshift(updated);
      const products = this.get<Product[]>(STORAGE_KEYS.PRODUCTS, []);
      let productsModified = false;

      // Increase product stock and recalculate Weighted Average Cost (WAC) & last purchase price
      const txs = this.get<InventoryTransaction[]>(STORAGE_KEYS.INVENTORY_TX, []);

      purchase.items.forEach((item) => {
        if (item.product_id) {
          const prod = products.find((p) => p.id === item.product_id);
          if (prod) {
            const currentStock = Math.max(0, Number(prod.current_stock) || 0);
            const currentAvgCost = Number(prod.avg_cost_price) || Number(prod.purchase_price) || 0;
            const newQty = Number(item.quantity) || 0;
            const newRate = Number(item.purchase_rate) || 0;

            const totalQty = currentStock + newQty;
            const weightedAvg = totalQty > 0
              ? ((currentStock * currentAvgCost) + (newQty * newRate)) / totalQty
              : newRate;

            prod.current_stock = totalQty;
            prod.last_purchase_price = newRate;
            prod.avg_cost_price = Math.round(weightedAvg * 100) / 100;
            prod.purchase_price = newRate; // latest purchase rate
            productsModified = true;

            // Record transaction into inventory transaction ledger
            txs.unshift({
              id: crypto.randomUUID(),
              business_id: purchase.business_id,
              product_id: item.product_id,
              product_name: prod.name,
              transaction_type: 'purchase',
              quantity: newQty,
              unit_price: newRate,
              notes: `Purchase Bill ${purchase.bill_number} (Rate: ₹${newRate})`,
              created_at: new Date().toISOString(),
            });
          }
        }
      });

      if (productsModified) {
        this.set(STORAGE_KEYS.PRODUCTS, products);
        this.set(STORAGE_KEYS.INVENTORY_TX, txs);
        // Sync updated products to Supabase so stock persists across refreshes
        purchase.items.forEach((item) => {
          if (item.product_id) {
            const prod = products.find((p) => p.id === item.product_id);
            if (prod) {
              supabaseSync.syncProduct(prod);
            }
          }
        });
      }

      // Update supplier balance
      if (purchase.supplier_id) {
        const supplier = this.getPartyById(purchase.supplier_id);
        if (supplier) {
          supplier.current_balance = (supplier.current_balance || 0) - (purchase.balance_due ?? purchase.grand_total);
          this.saveParty(supplier);
        }
      }
    }
    this.set(STORAGE_KEYS.PURCHASES, list);
    return updated;
  }

  // Notifications
  getNotifications(businessId: string): Notification[] {
    this.initSeed();
    return this.get<Notification[]>(STORAGE_KEYS.NOTIFICATIONS, []).filter((n) => n.business_id === businessId);
  }

  addNotification(n: Notification): void {
    const list = this.get<Notification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
    list.unshift(n);
    this.set(STORAGE_KEYS.NOTIFICATIONS, list.slice(0, 50));
  }

  markNotificationAsRead(id: string): void {
    const list = this.get<Notification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
    const item = list.find((n) => n.id === id);
    if (item) {
      item.is_read = true;
      this.set(STORAGE_KEYS.NOTIFICATIONS, list);
    }
  }

  markAllNotificationsAsRead(businessId: string): void {
    const list = this.get<Notification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
    list.forEach((n) => {
      if (n.business_id === businessId) n.is_read = true;
    });
    this.set(STORAGE_KEYS.NOTIFICATIONS, list);
  }

  // Audit Logs
  getAuditLogs(businessId: string): AuditLog[] {
    this.initSeed();
    return this.get<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, []).filter((a) => a.business_id === businessId);
  }

  logAudit(businessId: string, action: string, entityType: string, entityId: string, details?: Record<string, any>): void {
    const logs = this.get<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, []);
    const user = this.getCurrentUser();
    logs.unshift({
      id: crypto.randomUUID(),
      business_id: businessId,
      user_id: user.id,
      user_email: user.email,
      action,
      entity_type: entityType,
      entity_id: entityId,
      details,
      created_at: new Date().toISOString(),
    });
    this.set(STORAGE_KEYS.AUDIT_LOGS, logs.slice(0, 200));
  }

  // Export Complete Backup
  exportAllData(businessId: string): string {
    const data = {
      business: this.getBusinessById(businessId),
      parties: this.getParties(businessId),
      products: this.getProducts(businessId),
      boms: this.getBOMs(businessId),
      productionRuns: this.getProductionRuns(businessId),
      invoices: this.getInvoices(businessId),
      quotations: this.getQuotations(businessId),
      payments: this.getPayments(businessId),
      expenses: this.getExpenses(businessId),
      purchases: this.getPurchases(businessId),
      inventory: this.getInventoryTransactions(businessId),
      auditLogs: this.getAuditLogs(businessId),
      exportedAt: new Date().toISOString(),
      version: '1.1.0',
    };
    return JSON.stringify(data, null, 2);
  }

  // Import & Restore Complete Database Backup
  importDatabaseBackup(backupData: any, ownerId?: string): { success: boolean; business?: Business; error?: string } {
    try {
      if (!backupData || typeof backupData !== 'object') {
        return { success: false, error: 'Invalid backup file format. Expected a JSON object.' };
      }

      const business = backupData.business;
      if (!business || !business.id || !business.name) {
        return { success: false, error: 'Backup does not contain a valid business profile.' };
      }

      // If an authenticated user is importing, reassign owner_id to user.id
      if (ownerId) {
        business.owner_id = ownerId;
      }

      // 1. Save Business
      this.saveBusiness(business);
      this.setActiveBusinessId(business.id);

      // 2. Merge Parties
      if (Array.isArray(backupData.parties)) {
        const existingParties = this.get<Party[]>(STORAGE_KEYS.PARTIES, []);
        const otherBizParties = existingParties.filter((p) => p.business_id !== business.id);
        const importedParties = backupData.parties.map((p: any) => ({ ...p, business_id: business.id }));
        this.set(STORAGE_KEYS.PARTIES, [...otherBizParties, ...importedParties]);
      }

      // 3. Merge Products
      if (Array.isArray(backupData.products)) {
        const existingProducts = this.get<Product[]>(STORAGE_KEYS.PRODUCTS, []);
        const otherBizProds = existingProducts.filter((p) => p.business_id !== business.id);
        const currentBizExistingMap = new Map(
          existingProducts.filter((p) => p.business_id === business.id).map((p) => [p.id, p])
        );

        const importedProds = backupData.products.map((p: any) => {
          const existing = currentBizExistingMap.get(p.id);
          const resolvedItemType = p.item_type || existing?.item_type || 'raw_material';
          return {
            ...existing,
            ...p,
            business_id: business.id,
            item_type: resolvedItemType,
            avg_cost_price: p.avg_cost_price ?? existing?.avg_cost_price ?? p.purchase_price ?? 0,
            last_purchase_price: p.last_purchase_price ?? existing?.last_purchase_price ?? p.purchase_price ?? 0,
            min_selling_price: p.min_selling_price ?? existing?.min_selling_price ?? 0,
            bom_id: p.bom_id || existing?.bom_id,
          };
        });

        // Retain any locally created products that were not yet in the remote pull
        const importedIds = new Set(importedProds.map((p: any) => p.id));
        const localOnlyProds = existingProducts.filter(
          (p) => p.business_id === business.id && !importedIds.has(p.id)
        );

        this.set(STORAGE_KEYS.PRODUCTS, [...otherBizProds, ...importedProds, ...localOnlyProds]);
      }

      // 3b. Merge BOMs
      if (Array.isArray(backupData.boms)) {
        const existingBoms = this.get<BOM[]>(STORAGE_KEYS.BOMS, []);
        const otherBizBoms = existingBoms.filter((b) => b.business_id !== business.id);
        const importedBoms = backupData.boms.map((b: any) => ({ ...b, business_id: business.id }));
        this.set(STORAGE_KEYS.BOMS, [...otherBizBoms, ...importedBoms]);
      }

      // 3c. Merge Production Runs
      if (Array.isArray(backupData.productionRuns)) {
        const existingRuns = this.get<ProductionRun[]>(STORAGE_KEYS.PRODUCTION_RUNS, []);
        const otherBizRuns = existingRuns.filter((r) => r.business_id !== business.id);
        const importedRuns = backupData.productionRuns.map((r: any) => ({ ...r, business_id: business.id }));
        this.set(STORAGE_KEYS.PRODUCTION_RUNS, [...otherBizRuns, ...importedRuns]);
      }

      // 4. Merge Invoices
      if (Array.isArray(backupData.invoices)) {
        const existingInvoices = this.get<Invoice[]>(STORAGE_KEYS.INVOICES, []);
        const otherBizInvs = existingInvoices.filter((i) => i.business_id !== business.id);
        const importedInvs = backupData.invoices.map((i: any) => ({ ...i, business_id: business.id }));
        this.set(STORAGE_KEYS.INVOICES, [...otherBizInvs, ...importedInvs]);
      }

      // 5. Merge Quotations
      if (Array.isArray(backupData.quotations)) {
        const existingQtns = this.get<Quotation[]>(STORAGE_KEYS.QUOTATIONS, []);
        const otherBizQtns = existingQtns.filter((q) => q.business_id !== business.id);
        const importedQtns = backupData.quotations.map((q: any) => ({ ...q, business_id: business.id }));
        this.set(STORAGE_KEYS.QUOTATIONS, [...otherBizQtns, ...importedQtns]);
      }

      // 6. Merge Payments
      if (Array.isArray(backupData.payments)) {
        const existingPayments = this.get<Payment[]>(STORAGE_KEYS.PAYMENTS, []);
        const otherBizPays = existingPayments.filter((p) => p.business_id !== business.id);
        const currentBizExistingMap = new Map(
          existingPayments.filter((p) => p.business_id === business.id).map((p) => [p.id, p])
        );

        const importedPays = backupData.payments.map((p: any) => {
          const existing = currentBizExistingMap.get(p.id);
          const payment_type =
            p.payment_type ||
            existing?.payment_type ||
            (p.to_party_id || p.notes?.includes('Transfer') ? 'party_to_party' : 'party_to_business');
          const from_party_id = p.from_party_id || existing?.from_party_id || p.party_id;
          const from_party_name = p.from_party_name || existing?.from_party_name;
          const to_party_id = p.to_party_id || existing?.to_party_id;
          const to_party_name = p.to_party_name || existing?.to_party_name;
          const party_name =
            p.party_name ||
            existing?.party_name ||
            (payment_type === 'party_to_party'
              ? `${from_party_name || 'Party 1'} ➔ ${to_party_name || 'Party 2'}`
              : undefined);

          return {
            ...existing,
            ...p,
            business_id: business.id,
            payment_type,
            from_party_id,
            from_party_name,
            to_party_id,
            to_party_name,
            party_name,
            invoice_number: p.invoice_number || existing?.invoice_number,
          };
        });

        // Retain any locally recorded payments that were not yet in the backup/remote pull
        const importedIds = new Set(importedPays.map((p: any) => p.id));
        const localOnlyPays = existingPayments.filter(
          (p) => p.business_id === business.id && !importedIds.has(p.id)
        );

        this.set(STORAGE_KEYS.PAYMENTS, [...otherBizPays, ...importedPays, ...localOnlyPays]);
      }

      // 7. Merge Expenses
      if (Array.isArray(backupData.expenses)) {
        const existingExpenses = this.get<Expense[]>(STORAGE_KEYS.EXPENSES, []);
        const otherBizExps = existingExpenses.filter((e) => e.business_id !== business.id);
        const importedExps = backupData.expenses.map((e: any) => ({ ...e, business_id: business.id }));
        this.set(STORAGE_KEYS.EXPENSES, [...otherBizExps, ...importedExps]);
      }

      // 8. Merge Purchases
      if (Array.isArray(backupData.purchases)) {
        const existingPurchases = this.get<Purchase[]>(STORAGE_KEYS.PURCHASES, []);
        const otherBizPurchases = existingPurchases.filter((p) => p.business_id !== business.id);
        const importedPurchases = backupData.purchases.map((p: any) => ({ ...p, business_id: business.id }));
        this.set(STORAGE_KEYS.PURCHASES, [...otherBizPurchases, ...importedPurchases]);
      }

      // 9. Merge Inventory Transactions
      if (Array.isArray(backupData.inventory)) {
        const existingTx = this.get<InventoryTransaction[]>(STORAGE_KEYS.INVENTORY_TX, []);
        const otherBizTx = existingTx.filter((t) => t.business_id !== business.id);
        const importedTx = backupData.inventory.map((t: any) => ({ ...t, business_id: business.id }));
        this.set(STORAGE_KEYS.INVENTORY_TX, [...otherBizTx, ...importedTx]);
      }

      // Audit Log
      this.logAudit(business.id, 'restore_database', 'database', business.id, {
        importedAt: new Date().toISOString(),
      });

      // Synchronize to Supabase cloud in the background
      supabaseSync.syncAllLocalData(business.id).catch((err) => {
        console.warn('Sync after restore exception:', err);
      });

      return { success: true, business };
    } catch (err: any) {
      console.error('Failed to import database backup:', err);
      return { success: false, error: err?.message || 'Failed to restore backup' };
    }
  }
}

export const storageService = new LocalStore();
