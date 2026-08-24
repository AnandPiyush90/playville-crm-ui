import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../auth.service';
import { ToastService } from '../../toast/toast.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { finalize } from 'rxjs/operators';
import { InvoiceInventoryApiService, ProductResponse } from '../invoice-inventory-api.service';
import { BirthdayBookingApiService, BirthdayCatalogItem } from './birthday-booking-api.service';

@Component({
  selector: 'app-birthday-catalog-settings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, LoadingSpinnerComponent],
  templateUrl: './birthday-catalog-settings.component.html',
  styleUrls: ['./birthday-catalog-settings.component.scss'],
})
export class BirthdayCatalogSettingsComponent implements OnInit {
  loading = false;
  saving = false;
  error = '';
  items: BirthdayCatalogItem[] = [];
  skus: Array<{ id: number; label: string; available: number }> = [];
  editingId?: number;
  role = 'staff';
  isAdmin = false;
  branchDrafts: Record<number, { displayNameOverride: string; unitPriceOverride: string | null; available: boolean; reserveInventory: boolean }> = {};

  form = new FormBuilder().group({
    itemCode: ['', [Validators.required, Validators.pattern(/^[A-Z0-9][A-Z0-9_-]*$/)]],
    category: ['FOOD', Validators.required],
    itemName: ['', Validators.required],
    description: [''],
    unitLabel: ['item', Validators.required],
    unitPrice: [0, [Validators.required, Validators.min(0)]],
    taxRate: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    inventoryMode: ['NONE', Validators.required],
    skuId: [null as number | null],
    minimumOrderQuantity: [1, [Validators.required, Validators.min(0.001)]],
    leadTimeDays: [0, [Validators.required, Validators.min(0)]],
    active: [true],
  });

  constructor(private api: BirthdayBookingApiService, private inventoryApi: InvoiceInventoryApiService,
              private auth: AuthService, private toast: ToastService, private cdr: ChangeDetectorRef) {
    this.role = this.auth.getUser()?.role?.toLowerCase() ?? 'staff';
    this.isAdmin = this.role === 'admin';
  }

  ngOnInit() { this.load(); this.loadSkus(); }

  load() {
    this.loading = true; this.error = '';
    this.api.listCatalogConfiguration().subscribe({
      next: items => { this.items = items ?? []; this.branchDrafts = {}; this.items.forEach(item => this.branchDrafts[item.id] = {
        displayNameOverride: item.displayNameOverride ?? '', unitPriceOverride: item.branchPriceOverride ?? null,
        available: item.available ?? true, reserveInventory: item.reserveInventory ?? false,
      }); this.loading = false; this.cdr.detectChanges(); },
      error: error => { this.loading = false; this.error = error?.error?.message || 'Unable to load birthday offerings.'; this.cdr.detectChanges(); },
    });
  }

  private loadSkus() {
    this.inventoryApi.searchProducts({ size: 100 }).subscribe({ next: (response: any) => {
      const products: ProductResponse[] = response?.content ?? response?.items ?? (Array.isArray(response) ? response : []);
      this.skus = products.flatMap(product => (product.skus ?? []).filter(sku => sku.active !== false).map(sku => ({
        id: sku.id, label: `${product.productName || product.name} · ${sku.skuCode}`, available: Number(sku.availableQuantity ?? 0),
      }))); this.cdr.detectChanges();
    }, error: () => this.skus = [] });
  }

  edit(item: BirthdayCatalogItem) {
    this.editingId = item.id; this.form.patchValue({ itemCode: item.itemCode ?? this.codeFrom(item), category: item.category,
      itemName: item.itemName, description: item.description ?? '', unitLabel: item.unitLabel, unitPrice: Number(item.baseUnitPrice ?? item.unitPrice),
      taxRate: Number(item.taxRate), inventoryMode: item.inventoryMode ?? 'NONE', skuId: item.skuId ?? null,
      minimumOrderQuantity: Number(item.minimumOrderQuantity ?? 1), leadTimeDays: item.leadTimeDays ?? 0, active: item.active ?? true });
  }

  clear() { this.editingId = undefined; this.form.reset({ itemCode: '', category: 'FOOD', itemName: '', description: '', unitLabel: 'item', unitPrice: 0,
    taxRate: 0, inventoryMode: 'NONE', skuId: null, minimumOrderQuantity: 1, leadTimeDays: 0, active: true }); }

  saveGlobal() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const raw = this.form.getRawValue();
    if (raw.inventoryMode !== 'NONE' && !raw.skuId) { this.toast.error('Select an inventory SKU for an inventory-managed offering.'); return; }
    const payload = { ...raw, itemCode: raw.itemCode!.trim().toUpperCase(), itemName: raw.itemName!.trim(), unitLabel: raw.unitLabel!.trim() };
    this.saving = true;
    this.cdr.detectChanges();
    const request = this.editingId ? this.api.updateCatalogItem(this.editingId, payload) : this.api.createCatalogItem(payload);
    request.pipe(finalize(() => {
      this.saving = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: () => { this.toast.success(this.editingId ? 'Birthday offering updated.' : 'Birthday offering created.'); this.clear(); this.load(); },
      error: error => { this.toast.error(error?.error?.message || 'Unable to save birthday offering.'); },
    });
  }

  saveBranch(item: BirthdayCatalogItem) {
    const draft = this.branchDrafts[item.id];
    if (draft.reserveInventory && !item.skuId) { this.toast.error('Admin must link a SKU before stock reservation can be enabled.'); return; }
    this.saving = true;
    this.cdr.detectChanges();
    this.api.configureBranchCatalogItem(item.id, { ...draft, unitPriceOverride: draft.unitPriceOverride === '' ? null : draft.unitPriceOverride }).pipe(finalize(() => {
      this.saving = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: () => { this.toast.success(`${item.itemName} branch configuration saved.`); this.load(); },
      error: error => { this.toast.error(error?.error?.message || 'Unable to save branch configuration.'); },
    });
  }

  private codeFrom(item: BirthdayCatalogItem) { return `${item.category}-${item.itemName}`.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/-+$/g, ''); }
}
