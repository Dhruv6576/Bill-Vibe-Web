import { supabaseSync } from '../../services/supabaseSync';
import React, { useState, useRef, useEffect } from 'react';
import {
  Building2,
  CloudUpload,
  FileCheck,
  CreditCard,
  QrCode,
  Users,
  ShieldCheck,
  Download,
  Save,
  CheckCircle2,
  FileText,
  Clock,
  Upload,
  FileDown,
  Database,
  Sparkles,
} from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { storageService } from '../../services/storageService';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { PhoneInput } from '../../components/common/PhoneInput';
import { Select } from '../../components/common/Select';
import { Textarea } from '../../components/common/Textarea';
import { Badge } from '../../components/common/Badge';
import { GST_STATES } from '../../utils/gstEngine';
import { formatDate, formatINR, formatPartyBalanceLabel } from '../../utils/currency';
import { useNotification } from '../../context/NotificationContext';
import { useAuth } from '../../context/AuthContext';
import { generateFullBusinessDataPDF } from '../../utils/dataPdfHelper';
import { compressImageToDataUrl, cleanImageBackground } from '../../utils/imageCompressor';

export const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const { activeBusiness, updateActiveBusiness, activeBusinessId, refreshBusinesses } = useBusiness();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useNotification();

  const [isSyncing, setIsSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'tax' | 'invoice' | 'bank' | 'team' | 'audit' | 'backup'>('profile');
  const [selectedPartyForReport, setSelectedPartyForReport] = useState<string>('all');
  const parties = storageService.getParties(activeBusinessId);

  // Business Profile State
  const [formData, setFormData] = useState({
    name: activeBusiness?.name || '',
    tagline: activeBusiness?.tagline || '',
    business_type: activeBusiness?.business_type || 'Retail',
    email: activeBusiness?.email || '',
    phone: activeBusiness?.phone || '',
    website: activeBusiness?.website || '',
    address_line1: activeBusiness?.address_line1 || '',
    city: activeBusiness?.city || '',
    state: activeBusiness?.state || 'Gujarat',
    state_code: activeBusiness?.state_code || '24',
    pincode: activeBusiness?.pincode || '',
    is_gst_registered: activeBusiness?.is_gst_registered || false,
    gstin: activeBusiness?.gstin || '',
    pan: activeBusiness?.pan || '',
    invoice_prefix: activeBusiness?.invoice_prefix || 'INV',
    default_payment_terms: activeBusiness?.default_payment_terms || 'Due on Receipt',
    default_notes: activeBusiness?.default_notes || '',
    default_terms_conditions: activeBusiness?.default_terms_conditions || '',
    bank_name: activeBusiness?.bank_name || '',
    account_name: activeBusiness?.account_name || '',
    account_number: activeBusiness?.account_number || '',
    ifsc_code: activeBusiness?.ifsc_code || '',
    branch_name: activeBusiness?.branch_name || '',
    upi_id: activeBusiness?.upi_id || '',
    upi_qr_enabled: activeBusiness?.upi_qr_enabled ?? true,
    logo_url: activeBusiness?.logo_url || '',
    signature_url: activeBusiness?.signature_url || '',
  });

  useEffect(() => {
    if (activeBusiness) {
      setFormData({
        name: activeBusiness.name || '',
        tagline: activeBusiness.tagline || '',
        business_type: activeBusiness.business_type || 'Retail',
        email: activeBusiness.email || '',
        phone: activeBusiness.phone || '',
        website: activeBusiness.website || '',
        address_line1: activeBusiness.address_line1 || '',
        city: activeBusiness.city || '',
        state: activeBusiness.state || 'Gujarat',
        state_code: activeBusiness.state_code || '24',
        pincode: activeBusiness.pincode || '',
        is_gst_registered: activeBusiness.is_gst_registered || false,
        gstin: activeBusiness.gstin || '',
        pan: activeBusiness.pan || '',
        invoice_prefix: activeBusiness.invoice_prefix || 'INV',
        default_payment_terms: activeBusiness.default_payment_terms || 'Due on Receipt',
        default_notes: activeBusiness.default_notes || '',
        default_terms_conditions: activeBusiness.default_terms_conditions || '',
        bank_name: activeBusiness.bank_name || '',
        account_name: activeBusiness.account_name || '',
        account_number: activeBusiness.account_number || '',
        ifsc_code: activeBusiness.ifsc_code || '',
        branch_name: activeBusiness.branch_name || '',
        upi_id: activeBusiness.upi_id || '',
        upi_qr_enabled: activeBusiness.upi_qr_enabled ?? true,
        logo_url: activeBusiness.logo_url || '',
        signature_url: activeBusiness.signature_url || '',
      });
    }
  }, [activeBusiness]);

  const auditLogs = storageService.getAuditLogs(activeBusinessId);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateActiveBusiness(formData);
    showToast({
      type: 'success',
      title: 'Settings Saved',
      message: 'Business configurations updated successfully.',
    });
  };

  const handleDownloadFullBackup = () => {
    const jsonStr = storageService.exportAllData(activeBusinessId);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BillVibe_Backup_${activeBusiness?.name?.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast({ type: 'success', title: 'Backup Downloaded', message: 'Complete JSON archive saved.' });
  };

  const handleDownloadPDFReport = () => {
    if (!activeBusiness) return;
    try {
      const isSpecificParty = selectedPartyForReport !== 'all';
      const targetParty = isSpecificParty ? parties.find((p) => p.id === selectedPartyForReport) : null;
      showToast({
        type: 'info',
        title: isSpecificParty ? 'Generating Party Statement...' : 'Generating Business Report...',
        message: isSpecificParty
          ? `Compiling account statement and payment history for ${targetParty?.name || 'party'}.`
          : 'Compiling all business records with complete party ledgers.',
      });
      generateFullBusinessDataPDF(activeBusinessId, activeBusiness, selectedPartyForReport);
      showToast({
        type: 'success',
        title: isSpecificParty ? 'Statement Downloaded' : 'PDF Report Downloaded',
        message: isSpecificParty
          ? `Account statement for ${targetParty?.name || 'party'} saved.`
          : 'Comprehensive business report saved.',
      });
    } catch (err: any) {
      console.error('PDF report error:', err);
      showToast({ type: 'error', title: 'Export Failed', message: err?.message || 'Could not generate PDF.' });
    }
  };

  const handleFileUploadAndRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        const res = storageService.importDatabaseBackup(parsed, activeBusiness?.owner_id);
        if (res.success) {
          showToast({
            type: 'success',
            title: 'Database Restored!',
            message: `Successfully restored ${res.business?.name} and synced with Supabase.`,
          });
          refreshBusinesses();
        } else {
          showToast({
            type: 'error',
            title: 'Restore Failed',
            message: res.error || 'Invalid backup data format.',
          });
        }
      } catch {
        showToast({
          type: 'error',
          title: 'Invalid File',
          message: 'The selected file is not a valid JSON database backup.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      showToast({ type: 'info', title: 'Processing Logo...', message: 'Optimizing image with transparent background.' });
      const compressedDataUrl = await compressImageToDataUrl(file, 400, 160, { removeWhiteBg: true });
      setFormData((prev) => ({ ...prev, logo_url: compressedDataUrl }));
      updateActiveBusiness({ logo_url: compressedDataUrl });
      showToast({
        type: 'success',
        title: 'Logo Saved',
        message: 'Business logo uploaded with transparent background.',
      });
    } catch (err) {
      console.error('Error processing logo image:', err);
      showToast({ type: 'error', title: 'Upload Failed', message: 'Could not process the logo image.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleMakeLogoTransparent = async () => {
    if (!formData.logo_url) return;
    try {
      showToast({ type: 'info', title: 'Removing Background...', message: 'Converting white pixels to transparent.' });
      const transparentDataUrl = await cleanImageBackground(formData.logo_url);
      setFormData((prev) => ({ ...prev, logo_url: transparentDataUrl }));
      updateActiveBusiness({ logo_url: transparentDataUrl });
      showToast({
        type: 'success',
        title: 'Logo Background Removed',
        message: 'White background converted to transparent.',
      });
    } catch (err) {
      console.error('Error making logo transparent:', err);
      showToast({ type: 'error', title: 'Failed', message: 'Could not convert logo background.' });
    }
  };

  const handleRemoveLogo = () => {
    setFormData((prev) => ({ ...prev, logo_url: '' }));
    updateActiveBusiness({ logo_url: '' });
    showToast({
      type: 'info',
      title: 'Logo Removed',
      message: 'Business logo removed from invoices.',
    });
  };

  const handleSignatureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      showToast({ type: 'info', title: 'Processing Signature...', message: 'Optimizing image with transparent background.' });
      const compressedDataUrl = await compressImageToDataUrl(file, 400, 200, { removeWhiteBg: true });
      setFormData((prev) => ({ ...prev, signature_url: compressedDataUrl }));
      updateActiveBusiness({ signature_url: compressedDataUrl });
      showToast({
        type: 'success',
        title: 'Signature Saved',
        message: 'Signature uploaded with transparent background.',
      });
    } catch (err) {
      console.error('Error processing signature:', err);
      showToast({ type: 'error', title: 'Upload Failed', message: 'Could not process the signature image.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleMakeSignatureTransparent = async () => {
    if (!formData.signature_url) return;
    try {
      showToast({ type: 'info', title: 'Removing Background...', message: 'Converting white pixels to transparent.' });
      const transparentDataUrl = await cleanImageBackground(formData.signature_url);
      setFormData((prev) => ({ ...prev, signature_url: transparentDataUrl }));
      updateActiveBusiness({ signature_url: transparentDataUrl });
      showToast({
        type: 'success',
        title: 'Signature Background Removed',
        message: 'White background converted to transparent.',
      });
    } catch (err) {
      console.error('Error making signature transparent:', err);
      showToast({ type: 'error', title: 'Failed', message: 'Could not convert signature background.' });
    }
  };

  const handleRemoveSignature = () => {
    setFormData((prev) => ({ ...prev, signature_url: '' }));
    updateActiveBusiness({ signature_url: '' });
    showToast({
      type: 'info',
      title: 'Signature Removed',
      message: 'Signature removed from invoices.',
    });
  };

  const teamMembers = [
    {
      name: `${user?.full_name || 'Account Owner'} (You)`,
      email: user?.email || activeBusiness?.email || 'owner@billvibe.com',
      role: 'Owner',
      permissions: 'Full Superadmin Access',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-slate-100">
          Business Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Configure business details, GST rules, invoice numbering, bank details, and team members
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('profile')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'profile' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Company Profile
        </button>
        <button
          onClick={() => setActiveTab('tax')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'tax' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          GST & Tax
        </button>
        <button
          onClick={() => setActiveTab('invoice')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'invoice' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Invoice Numbering & Terms
        </button>
        <button
          onClick={() => setActiveTab('bank')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'bank' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Bank & UPI QR
        </button>
        <button
          onClick={() => setActiveTab('team')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'team' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Team & Roles
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'audit' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Audit Log
        </button>
        <button
          onClick={() => setActiveTab('backup')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'backup' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Data Backup
        </button>
      </div>

      {/* Profile Form */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 max-w-2xl">
          <Input
            label="Business / Trading Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
          />
          <Input
            label="Business Tagline / Subtitle"
            value={formData.tagline}
            onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Official Email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
            <PhoneInput
              label="Phone Number"
              value={formData.phone}
              onChange={(val) => setFormData({ ...formData, phone: val })}
            />
          </div>
          <Input
            label="Street Address"
            value={formData.address_line1}
            onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="City"
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
            />
            <Select
              label="State (GST State)"
              value={formData.state_code}
              onChange={(e) => {
                const matched = GST_STATES.find((s) => s.code === e.target.value);
                setFormData({
                  ...formData,
                  state_code: e.target.value,
                  state: matched?.name || formData.state,
                });
              }}
              options={GST_STATES.map((s) => ({
                value: s.code,
                label: `${s.code} - ${s.name}`,
              }))}
            />
            <Input
              label="PIN Code"
              value={formData.pincode}
              onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {/* Business Logo */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 space-y-3">
              <div>
                <label className="text-sm font-semibold text-slate-800 dark:text-slate-200 block">
                  Business Logo
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Displays at the top header of tax invoices and quotations.
                </p>
              </div>

              <input
                type="file"
                ref={logoInputRef}
                accept="image/*"
                className="hidden"
                onChange={handleLogoUpload}
              />

              {formData.logo_url ? (
                <div className="flex items-center justify-between gap-3 p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="h-14 max-w-[150px] flex items-center justify-center bg-slate-50 dark:bg-slate-900 rounded-lg p-1.5 border border-dashed border-slate-300 dark:border-slate-700 overflow-hidden">
                    <img
                      src={formData.logo_url}
                      alt="Business Logo"
                      className="max-h-full max-w-full object-contain mix-blend-multiply"
                      style={{ mixBlendMode: 'multiply' }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleMakeLogoTransparent}
                      leftIcon={<Sparkles className="w-3.5 h-3.5 text-amber-500" />}
                      title="Make background transparent"
                    >
                      Make Transparent
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => logoInputRef.current?.click()}
                      leftIcon={<Upload className="w-3.5 h-3.5" />}
                    >
                      Change
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveLogo}
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => logoInputRef.current?.click()}
                  className="cursor-pointer p-4 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600 flex flex-col items-center justify-center text-center space-y-1.5 transition-colors bg-white dark:bg-slate-900"
                >
                  <Upload className="w-5 h-5 text-slate-400" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Click to Upload Business Logo
                  </p>
                  <p className="text-[11px] text-slate-400">PNG, JPG, SVG (Auto-compressed)</p>
                </div>
              )}
            </div>

            {/* Digital Signature / Stamp */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 space-y-3">
              <div>
                <label className="text-sm font-semibold text-slate-800 dark:text-slate-200 block">
                  Digital Signature / Stamp
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Appears above Authorized Signatory line on all tax bills.
                </p>
              </div>

              <input
                type="file"
                ref={signatureInputRef}
                accept="image/*"
                className="hidden"
                onChange={handleSignatureUpload}
              />

              {formData.signature_url ? (
                <div className="flex items-center justify-between gap-3 p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="h-14 max-w-[150px] flex items-center justify-center bg-slate-50 dark:bg-slate-900 rounded-lg p-1.5 border border-dashed border-slate-300 dark:border-slate-700 overflow-hidden">
                    <img
                      src={formData.signature_url}
                      alt="Authorized Signature"
                      className="max-h-full max-w-full object-contain mix-blend-multiply"
                      style={{ mixBlendMode: 'multiply' }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleMakeSignatureTransparent}
                      leftIcon={<Sparkles className="w-3.5 h-3.5 text-amber-500" />}
                      title="Make background transparent"
                    >
                      Make Transparent
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => signatureInputRef.current?.click()}
                      leftIcon={<Upload className="w-3.5 h-3.5" />}
                    >
                      Change
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveSignature}
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => signatureInputRef.current?.click()}
                  className="cursor-pointer p-4 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600 flex flex-col items-center justify-center text-center space-y-1.5 transition-colors bg-white dark:bg-slate-900"
                >
                  <Upload className="w-5 h-5 text-slate-400" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Click to Upload Signature / Stamp
                  </p>
                  <p className="text-[11px] text-slate-400">PNG, JPG with transparent or white background</p>
                </div>
              )}
            </div>
          </div>
          <div className="pt-2">
            <Button type="submit" size="sm" leftIcon={<Save className="w-4 h-4" />}>
              Save Profile Changes
            </Button>
          </div>
        </form>
      )}

      {/* GST & Tax */}
      {activeTab === 'tax' && (
        <form onSubmit={handleSaveProfile} className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 max-w-2xl">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.is_gst_registered}
                onChange={(e) => setFormData({ ...formData, is_gst_registered: e.target.checked })}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
              <span>Registered under Indian GST</span>
            </label>
          </div>
          <Input
            label="GSTIN (15-Digit)"
            placeholder="24AABCS1429B1Z8"
            value={formData.gstin}
            onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
          />
          <Input
            label="PAN"
            placeholder="AABCS1429B"
            value={formData.pan}
            onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
          />
          <div className="pt-2">
            <Button type="submit" size="sm" leftIcon={<Save className="w-4 h-4" />}>
              Save Tax Settings
            </Button>
          </div>
        </form>
      )}

      {/* Invoice Settings & Numbering */}
      {activeTab === 'invoice' && (
        <form onSubmit={handleSaveProfile} className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 max-w-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Invoice Series Prefix"
              value={formData.invoice_prefix}
              onChange={(e) => setFormData({ ...formData, invoice_prefix: e.target.value.toUpperCase() })}
              helperText="Example: SHE-26 -> SHE-26-00001"
            />
            <Select
              label="Default Payment Terms"
              value={formData.default_payment_terms}
              onChange={(e) => setFormData({ ...formData, default_payment_terms: e.target.value })}
              options={[
                { value: 'Due on Receipt', label: 'Due on Receipt' },
                { value: 'Net 7 Days', label: 'Net 7 Days' },
                { value: 'Net 15 Days', label: 'Net 15 Days' },
                { value: 'Net 30 Days', label: 'Net 30 Days' },
              ]}
            />
          </div>
          <Input
            label="Default Customer Notes"
            value={formData.default_notes}
            onChange={(e) => setFormData({ ...formData, default_notes: e.target.value })}
          />
          <Textarea
            label="Default Terms & Conditions"
            rows={3}
            value={formData.default_terms_conditions}
            onChange={(e) => setFormData({ ...formData, default_terms_conditions: e.target.value })}
          />
          <div className="pt-2">
            <Button type="submit" size="sm" leftIcon={<Save className="w-4 h-4" />}>
              Save Invoicing Defaults
            </Button>
          </div>
        </form>
      )}

      {/* Bank & UPI QR */}
      {activeTab === 'bank' && (
        <form onSubmit={handleSaveProfile} className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 max-w-2xl">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.upi_qr_enabled}
                onChange={(e) => setFormData({ ...formData, upi_qr_enabled: e.target.checked })}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
              <span>Enable Dynamic UPI Payment QR Code on all invoices</span>
            </label>
          </div>
          <Input
            label="UPI ID (VPA) for Payment QR"
            placeholder="e.g. shreehari@okhdfcbank"
            value={formData.upi_id}
            onChange={(e) => setFormData({ ...formData, upi_id: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Input
              label="Bank Name"
              placeholder="e.g. HDFC Bank"
              value={formData.bank_name}
              onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
            />
            <Input
              label="Account Holder Name"
              placeholder="e.g. Shree Hari Electronics"
              value={formData.account_name}
              onChange={(e) => setFormData({ ...formData, account_name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Account Number"
              placeholder="50200041234567"
              value={formData.account_number}
              onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
            />
            <Input
              label="IFSC Code"
              placeholder="HDFC0000123"
              value={formData.ifsc_code}
              onChange={(e) => setFormData({ ...formData, ifsc_code: e.target.value.toUpperCase() })}
            />
          </div>
          <div className="pt-2">
            <Button type="submit" size="sm" leftIcon={<Save className="w-4 h-4" />}>
              Save Bank & UPI Details
            </Button>
          </div>
        </form>
      )}

      {/* Team & Roles */}
      {activeTab === 'team' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4 max-w-3xl w-full overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Team Members & Permissions</h3>
              <p className="text-xs text-slate-500">Collaborate with accountants and staff</p>
            </div>
            <Button size="sm" leftIcon={<Users className="w-3.5 h-3.5" />}>
              Invite Member
            </Button>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[500px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase">
                  <th className="py-2.5 px-3">Member</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Permissions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {teamMembers.map((m, idx) => (
                  <tr key={idx}>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{m.name}</p>
                      <p className="text-slate-400">{m.email}</p>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={m.role === 'Owner' ? 'purple' : 'info'}>{m.role}</Badge>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400">{m.permissions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Log */}
      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4 max-w-4xl w-full overflow-hidden">
          <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Audit Trail History</h3>
            <span className="text-xs text-slate-400">{auditLogs.length} Events logged</span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">No events logged yet.</div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[500px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase">
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3 px-3 text-slate-500">{formatDate(log.created_at, 'long')}</td>
                      <td className="py-3 px-3 font-medium text-slate-900 dark:text-slate-100">{log.user_email || 'Owner'}</td>
                      <td className="py-3 px-3">
                        <Badge variant="neutral">{log.action}</Badge>
                      </td>
                      <td className="py-3 px-3 uppercase text-slate-600 dark:text-slate-400">{log.entity_type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Backup & Export */}
      {activeTab === 'backup' && (
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-6 max-w-2xl">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Enterprise Data Export & Database Restore</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Download your business data in printable multi-page PDF format or export a direct database backup file that can be re-uploaded anytime.
            </p>
          </div>

          {/* Hidden File Input for Database Restore */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUploadAndRestore}
            accept=".json,application/json"
            className="hidden"
          />

          {/* Option 1: PDF Report & Party Statements */}
          <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 space-y-3">
            <div className="flex items-start gap-1.5">
              <FileDown className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-bold text-indigo-900 dark:text-indigo-200">1. Business PDF Report & Party Statements</p>
                <p className="text-xs text-indigo-700 dark:text-indigo-400 mt-0.5">
                  Printable multi-page audit document with company profile, financial KPIs, invoices, catalog, payments, and individual party ledger histories.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 max-w-sm">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Report / Statement Scope:
                </label>
                <select
                  value={selectedPartyForReport}
                  onChange={(e) => setSelectedPartyForReport(e.target.value)}
                  className="w-full text-xs rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 px-3 py-2 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="all">All Parties (Complete Business Audit & Ledgers)</option>
                  {parties.length > 0 && (
                    <optgroup label="Particular Party Payment History & Statement">
                      {parties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatPartyBalanceLabel(p.name, p.current_balance)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <Button
                size="md"
                onClick={handleDownloadPDFReport}
                leftIcon={<FileText className="w-4 h-4 text-indigo-600" />}
                className="bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 self-start sm:self-end"
              >
                {selectedPartyForReport === 'all' ? 'Download PDF Report' : 'Download Party Statement'}
              </Button>
            </div>
          </div>

          {/* Option 2: Database Backup JSON File */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <Database className="w-4.5 h-4.5 text-slate-600 dark:text-slate-300" />
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">2. Database Backup File (.json)</p>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Standard relational database dump formatted for direct re-upload and complete data restoration.
              </p>
            </div>
            <Button
              size="md"
              variant="outline"
              onClick={handleDownloadFullBackup}
              leftIcon={<Download className="w-4 h-4" />}
              className="shrink-0"
            >
              Export JSON Backup
            </Button>
          </div>

          {/* Option 3: Restore / Direct Upload Database File */}
          <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <Upload className="w-4.5 h-4.5 text-amber-600 dark:text-amber-400" />
                <p className="text-sm font-bold text-amber-900 dark:text-amber-200">Restore / Upload Database File</p>
              </div>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                Upload any previously exported .json backup file to immediately restore your business and sync with Supabase.
              </p>
            </div>
            <Button
              size="md"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<Upload className="w-4 h-4 text-amber-600" />}
              className="border-amber-300 dark:border-amber-700 hover:bg-amber-100/50 dark:hover:bg-amber-900/30 text-amber-900 dark:text-amber-200 shrink-0"
            >
              Upload Backup File
            </Button>
          </div>

          {/* Option 4: Cloud Sync */}
          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <CloudUpload className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
                <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">Supabase Cloud Sync</p>
              </div>
              <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                Push all local parties, products, invoices, payments, and settings directly to Supabase cloud tables.
              </p>
            </div>
            <Button
              size="md"
              variant="outline"
              onClick={async () => {
                setIsSyncing(true);
                const res = await supabaseSync.syncAllLocalData(activeBusinessId);
                setIsSyncing(false);
                showToast({
                  type: res.success ? 'success' : 'error',
                  title: res.success ? 'Cloud Synced' : 'Sync Error',
                  message: res.message,
                });
              }}
              isLoading={isSyncing}
              leftIcon={<CloudUpload className="w-4 h-4 text-emerald-600" />}
              className="border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100/50 text-emerald-900 dark:text-emerald-200 shrink-0"
            >
              Sync to Supabase
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
