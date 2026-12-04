import { ChangeDetectorRef, Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { timeout } from 'rxjs/operators';
import { CustomerEntitlement, CustomerService, CustomerDto, KidDto } from '../../customer.service';
import { CheckinResponse, CheckinService, CheckoutPreview, CheckoutRequest, SessionItem } from './checkin.service';
import { ToastService } from '../../toast/toast.service';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { CrmApiService, PackageResponse, PurchaseRequest } from '../crm-api.service';
import { InvoiceInventoryApiService, ProductResponse } from '../invoice-inventory-api.service';

import { NativeToggleDirective } from '../../shared/native-toggle.directive';

@Component({
  selector: 'app-checkin',
  standalone: true,
  imports: [CommonModule, FormsModule, LoadingSpinnerComponent, NativeToggleDirective],
  templateUrl: './checkin.component.html',
  styleUrls: ['./checkin.component.scss'],
})
export class CheckinComponent implements OnInit, OnDestroy {
  private readonly activeCacheKey = 'playville_active_checkins_cache';
  private readonly pendingPurchasesKey = 'playville_trial_checkout_pending_purchases';
  customer?: CustomerDto;
  loading = false;
  activeLoading = false;
  error = '';
  activeError = '';
  selectedKidIds: number[] = [];
  activeTrialEntitlements: CustomerEntitlement[] = [];
  selectedEntitlementId?: number;
  visitType: 'PAID_PACKAGE' | 'COMPLIMENTARY_TRIAL' = 'PAID_PACKAGE';
  checkinIdToCheckout?: number;
  activeCheckins: CheckinResponse[] = [];
  activePage = 0;
  activePageSize = 10;
  checkoutExtraCharges: Record<number, number | null> = {};
  checkoutNotes: Record<number, string> = {};
  checkoutPreviews: Record<number, CheckoutPreview | undefined> = {};
  conversionOutcomes: Record<number, 'PURCHASED' | 'FOLLOW_UP_REQUIRED' | 'DECLINED'> = {};
  conversionReasons: Record<number, 'PRICE' | 'NEEDS_TIME' | 'CHILD_NOT_INTERESTED' | 'WILL_RETURN' | 'OTHER' | undefined> = {};
  conversionPackageIds: Record<number, number | null> = {};
  conversionPaymentModes: Record<number, 'Cash' | 'UPI' | 'Card' | 'Online'> = {};
  conversionReferences: Record<number, string> = {};
  completedPurchaseIds: Record<number, number> = {};
  private conversionPurchaseKeys: Record<number, string> = {};
  packages: PackageResponse[] = [];
  saleSkus: Array<{ id: number; label: string; category: string; price: number; available: number; trackInventory: boolean }> = [];
  sessionItems: Record<number, SessionItem[]> = {};
  selectedSessionSku: Record<number, number | null> = {};
  sessionItemQuantity: Record<number, number> = {};
  sessionItemBusy: Record<number, boolean> = {};
  private qpSub?: Subscription;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private svc: CustomerService,
    private checkinSvc: CheckinService,
    private api: CrmApiService,
    private inventoryApi: InvoiceInventoryApiService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.activeCheckins = this.readCachedActiveCheckins();
    this.completedPurchaseIds = this.readPendingPurchases();
    this.loadActiveCheckins();
    this.loadPackages();

    // Subscribe to query param changes so navigation with new params always triggers load
    this.qpSub = this.route.queryParamMap.subscribe((qp) => {
      const paramKeys = ['customerId', 'customerid', 'customer', 'id'];
      let customerId: number | null = null;
      for (const k of paramKeys) {
        const v = qp.get(k);
        if (v) {
          const n = Number(v);
          if (!Number.isNaN(n) && n > 0) {
            customerId = n;
            break;
          }
        }
      }
      if (customerId) {
        this.loadCustomer(customerId);
      } else {
        this.customer = undefined;
        this.selectedKidIds = [];
        this.activeTrialEntitlements = [];
        this.selectedEntitlementId = undefined;
        this.error = '';
      }
    });
  }

  ngOnDestroy(): void {
    this.qpSub?.unsubscribe();
  }

  get activePageCount(): number {
    return Math.max(1, Math.ceil(this.activeCheckins.length / this.activePageSize));
  }

  pagedActiveCheckins(): CheckinResponse[] {
    const start = this.activePage * this.activePageSize;
    return this.activeCheckins.slice(start, start + this.activePageSize);
  }

  loadActiveCheckins() {
    this.loadSaleSkus();
    this.activeLoading = true;
    this.activeError = '';
    this.cdr.detectChanges();
    this.checkinSvc
      .getActiveCheckins()
      .subscribe({
        next: (rows) => {
          this.activeCheckins = this.mergeActiveRows(Array.isArray(rows) ? rows : [], this.readCachedActiveCheckins());
          this.activePage = Math.min(this.activePage, Math.max(0, this.activePageCount - 1));
          this.writeCachedActiveCheckins(this.activeCheckins);
          this.syncLoadedCustomerCheckoutState();
          this.initCheckoutForms();
          this.activeLoading = false;
          this.activeError = '';
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.activeCheckins = this.readCachedActiveCheckins();
          this.activePage = Math.min(this.activePage, Math.max(0, this.activePageCount - 1));
          this.syncLoadedCustomerCheckoutState();
          this.initCheckoutForms();
          this.activeLoading = false;
          this.activeError = this.activeCheckins.length
            ? 'Live active check-ins did not respond. Showing locally tracked check-ins from this browser.'
            : 'Unable to load active check-ins. You can still load a customer and check in.';
          this.cdr.detectChanges();
        },
      });
  }

  loadCustomer(id: number) {
    this.loading = true;
    this.error = '';
    this.customer = undefined;
    this.selectedKidIds = [];
    this.activeTrialEntitlements = [];
    this.selectedEntitlementId = undefined;
    this.visitType = 'PAID_PACKAGE';
    this.checkinIdToCheckout = undefined;
    this.cdr.detectChanges();
    this.svc
      .getCustomerById(id)
      .pipe(timeout(10000))
      .subscribe({
        next: (customer: CustomerDto) => {
          const kids = Array.isArray(customer.kids) ? customer.kids : [];
          this.customer = { ...customer, kids };
          this.mergeCustomerIntoCachedActiveCheckin();
          this.syncLoadedCustomerCheckoutState();
          this.selectFirstAvailableKid();
          this.loadTrialEntitlements(customer.id);
          this.loading = false;
          this.error = '';
          this.cdr.detectChanges();
        },
        error: (e: any) => {
          this.error = e?.message || 'Unable to load customer.';
          this.loading = false;
          this.cdr.detectChanges();
        },
      });
  }

  private loadTrialEntitlements(customerId: number) {
    this.svc.getCustomerEntitlements(customerId, 'ACTIVE', 'COMPLIMENTARY_TRIAL').subscribe({
      next: (entitlements) => {
        this.activeTrialEntitlements = Array.isArray(entitlements) ? entitlements : [];
        if (this.activeTrialEntitlements.length === 1) {
          this.selectedEntitlementId = this.activeTrialEntitlements[0].id;
          this.visitType = 'COMPLIMENTARY_TRIAL';
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.activeTrialEntitlements = [];
        this.cdr.detectChanges();
      },
    });
  }

  selectFunding(type: 'PAID_PACKAGE' | 'COMPLIMENTARY_TRIAL') {
    this.visitType = type;
    if (type !== 'COMPLIMENTARY_TRIAL') this.selectedEntitlementId = undefined;
  }

  trialEntitlementLabel(entitlement: CustomerEntitlement) {
    const expiry = entitlement.expiresAt ? `, expires ${new Date(entitlement.expiresAt).toLocaleDateString()}` : '';
    return `${entitlement.sessionsRemaining} session${entitlement.sessionsRemaining === 1 ? '' : 's'} remaining${expiry}`;
  }

  private syncLoadedCustomerCheckoutState() {
    if (!this.customer) {
      this.checkinIdToCheckout = undefined;
      return;
    }

    const active = this.getLoadedCustomerActiveCheckins()[0];
    this.checkinIdToCheckout = active ? this.getCheckinId(active) : undefined;
    this.selectedKidIds = this.selectedKidIds.filter((kidId) => !this.isKidCheckedIn(kidId));
    if (this.selectedKidIds.length === 0) {
      this.selectFirstAvailableKid();
    }
  }

  private initCheckoutForms() {
    this.activeCheckins.forEach((row) => {
      const id = this.getCheckinId(row);
      if (id && !(id in this.checkoutExtraCharges)) {
        this.checkoutExtraCharges[id] = null;
        this.checkoutNotes[id] = '';
        this.conversionOutcomes[id] = 'FOLLOW_UP_REQUIRED';
        this.conversionPackageIds[id] = null;
        this.conversionPaymentModes[id] = 'UPI';
        if (this.isTrialVisit(id)) this.loadCheckoutPreview(id);
      }
      if (id) {
        this.selectedSessionSku[id] ??= null;
        this.sessionItemQuantity[id] ??= 1;
        if (Array.isArray(row.sessionItems)) this.sessionItems[id] = row.sessionItems;
        else this.loadSessionItems(id);
      }
    });
  }

  private loadPackages() {
    this.api.listPackages().subscribe({
      next: (packages) => {
        this.packages = Array.isArray(packages) ? packages : [];
        this.cdr.detectChanges();
      },
      error: () => (this.packages = []),
    });
  }

  private loadSaleSkus() {
    this.inventoryApi.searchProducts({ active: true, size: 100 }).subscribe({
      next: (response: any) => {
        const products: ProductResponse[] = Array.isArray(response) ? response : (response?.content ?? response?.items ?? []);
        this.saleSkus = products.flatMap(product => (product.skus ?? [])
          .filter(sku => product.active !== false && product.productType === 'RETAIL' && sku.active !== false && sku.availableAtBranch !== false && (product.trackInventory === false || Number(sku.availableQuantity ?? 0) > 0))
          .map(sku => ({ id: sku.id, label: `${product.productName || product.name} - ${sku.skuCode}`, category: product.categoryName || 'Other', price: Number(sku.salePrice ?? sku.sellingPrice ?? 0), available: Number(sku.availableQuantity ?? 0), trackInventory: product.trackInventory !== false })));
        this.cdr.detectChanges();
      },
      error: () => { this.saleSkus = []; },
    });
  }

  get saleSkuCategories(): string[] { return [...new Set(this.saleSkus.map(item => item.category))].sort(); }
  saleSkusForCategory(category: string) { return this.saleSkus.filter(item => item.category === category); }

  private loadSessionItems(checkinId: number) {
    this.checkinSvc.getSessionItems(checkinId).subscribe({
      next: items => { this.sessionItems[checkinId] = items; this.cdr.detectChanges(); },
      error: () => undefined,
    });
  }

  addSessionItem(checkinId: number) {
    const skuId = this.selectedSessionSku[checkinId];
    const quantity = Number(this.sessionItemQuantity[checkinId] ?? 1);
    if (!skuId || quantity <= 0) { this.toast.error('Select an item and enter a valid quantity.'); return; }
    this.sessionItemBusy[checkinId] = true;
    this.checkinSvc.addSessionItem(checkinId, skuId, quantity).subscribe({
      next: items => { this.sessionItems[checkinId] = items; this.selectedSessionSku[checkinId] = null; this.sessionItemQuantity[checkinId] = 1; this.sessionItemBusy[checkinId] = false; this.toast.success('Item assigned to this visit.'); this.cdr.detectChanges(); },
      error: err => { this.sessionItemBusy[checkinId] = false; this.toast.error(err?.error?.message || 'Unable to assign item.'); this.cdr.detectChanges(); },
    });
  }

  changeSessionItemQuantity(checkinId: number, item: SessionItem, quantity: number) {
    if (quantity <= 0) { this.removeSessionItem(checkinId, item); return; }
    this.sessionItemBusy[checkinId] = true;
    this.checkinSvc.updateSessionItem(checkinId, item, quantity).subscribe({
      next: items => { this.sessionItems[checkinId] = items; this.sessionItemBusy[checkinId] = false; this.cdr.detectChanges(); },
      error: err => { this.sessionItemBusy[checkinId] = false; this.toast.error(err?.error?.message || 'Unable to update quantity.'); this.cdr.detectChanges(); },
    });
  }

  removeSessionItem(checkinId: number, item: SessionItem) {
    this.sessionItemBusy[checkinId] = true;
    this.checkinSvc.removeSessionItem(checkinId, item.id).subscribe({
      next: items => { this.sessionItems[checkinId] = items; this.sessionItemBusy[checkinId] = false; this.toast.success('Item removed and stock released.'); this.cdr.detectChanges(); },
      error: err => { this.sessionItemBusy[checkinId] = false; this.toast.error(err?.error?.message || 'Unable to remove item.'); this.cdr.detectChanges(); },
    });
  }

  sessionItemsTotal(checkinId: number): number {
    return (this.sessionItems[checkinId] ?? []).reduce((total, item) => total + Number(item.lineTotal || 0), 0);
  }

  hasSessionItems(checkinId: number): boolean {
    return (this.sessionItems[checkinId]?.length ?? 0) > 0;
  }

  private loadCheckoutPreview(checkinId: number) {
    if (this.checkoutPreviews[checkinId]) return;
    this.checkinSvc.getCheckoutPreview(checkinId).subscribe({
      next: (preview) => {
        this.checkoutPreviews[checkinId] = preview;
        this.cdr.detectChanges();
      },
      error: () => undefined,
    });
  }

  private readCachedActiveCheckins(): CheckinResponse[] {
    try {
      const raw = localStorage.getItem(this.activeCacheKey);
      const rows = raw ? JSON.parse(raw) : [];
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  }

  private readPendingPurchases(): Record<number, number> {
    try {
      const raw = localStorage.getItem(this.pendingPurchasesKey);
      const value = raw ? JSON.parse(raw) : {};
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch {
      return {};
    }
  }

  private writePendingPurchases() {
    try {
      localStorage.setItem(this.pendingPurchasesKey, JSON.stringify(this.completedPurchaseIds));
    } catch {}
  }

  private writeCachedActiveCheckins(rows: CheckinResponse[]) {
    try {
      localStorage.setItem(this.activeCacheKey, JSON.stringify(rows));
    } catch {}
  }

  private mergeActiveRows(apiRows: CheckinResponse[], cachedRows: CheckinResponse[]): CheckinResponse[] {
    const merged = new Map<string, CheckinResponse>();
    [...cachedRows, ...apiRows].forEach((row) => {
      const id = this.getCheckinId(row);
      const kidKey = this.getRowKidIds(row).sort((a, b) => a - b).join(',');
      const key = id ? `id:${id}` : `customer:${row.customerId}:kids:${kidKey || 'unknown'}`;
      merged.set(key, { ...merged.get(key), ...row });
    });
    return Array.from(merged.values());
  }

  private upsertCachedActiveCheckin(row: CheckinResponse) {
    const id = this.getCheckinId(row);
    if (!id) return;
    const rows = this.activeCheckins.filter((existing) => this.getCheckinId(existing) !== id);
    rows.unshift(row);
    this.writeCachedActiveCheckins(rows);
    this.activeCheckins = rows;
    this.initCheckoutForms();
    this.syncLoadedCustomerCheckoutState();
  }

  private removeCachedActiveCheckin(checkinId: number) {
    const rows = this.readCachedActiveCheckins().filter((row) => this.getCheckinId(row) !== checkinId);
    this.writeCachedActiveCheckins(rows);
  }

  private mergeCustomerIntoCachedActiveCheckin() {
    if (!this.customer) return;
    const active = this.activeCheckins.find((row) => row.customerId === this.customer?.id);
    if (!active) return;
    active.parentName = active.parentName || this.customer.parentName;
    active.phoneNumber = active.phoneNumber || this.customer.phoneNumber;
    active.sessionBalance = active.sessionBalance ?? this.customer.globalSessionBalance;
    this.writeCachedActiveCheckins(this.activeCheckins);
  }

  getCheckinId(row: CheckinResponse): number | undefined {
    return row.checkinId ?? row.id;
  }

  getLoadedCustomerActiveCheckin(): CheckinResponse | undefined {
    if (!this.customer) {
      return undefined;
    }
    return this.getLoadedCustomerActiveCheckins()[0];
  }

  getLoadedCustomerActiveCheckins(): CheckinResponse[] {
    if (!this.customer) {
      return [];
    }
    return this.activeCheckins.filter((row) => row.customerId === this.customer?.id);
  }

  getAvailableKids(): KidDto[] {
    const kids = this.customer?.kids ?? [];
    return kids.filter((kid) => !this.isKidCheckedIn(kid.id));
  }

  isKidCheckedIn(kidId: number): boolean {
    return this.activeCheckins.some((row) => this.getRowKidIds(row).includes(kidId));
  }

  activeKidNames(): string {
    const activeNames = new Set<string>();
    this.getLoadedCustomerActiveCheckins().forEach((row) => {
      const ids = this.getRowKidIds(row);
      const kids = this.customer?.kids ?? [];
      ids.forEach((id) => {
        const kid = kids.find((entry) => entry.id === id);
        activeNames.add(kid?.kidName || `Kid #${id}`);
      });
    });
    return Array.from(activeNames).join(', ');
  }

  kidNames(row: CheckinResponse): string {
    const kids = Array.isArray(row.kids) ? row.kids : [];
    return kids.length ? kids.map((kid) => kid.kidName).join(', ') : `${row.kidsCount ?? 0} kid(s)`;
  }

  ensureCheckoutForm(id: number) {
    if (!(id in this.checkoutExtraCharges)) {
      this.checkoutExtraCharges[id] = null;
      this.checkoutNotes[id] = '';
      this.conversionOutcomes[id] = 'FOLLOW_UP_REQUIRED';
      this.conversionPackageIds[id] = null;
      this.conversionPaymentModes[id] = 'UPI';
      if (this.isTrialVisit(id)) this.loadCheckoutPreview(id);
    }
  }

  private getRowKidIds(row: CheckinResponse): number[] {
    const ids = new Set<number>();
    if (row.kidId) ids.add(row.kidId);
    if (Array.isArray(row.kids)) {
      row.kids.forEach((kid) => {
        if (kid?.id) ids.add(kid.id);
      });
    }
    row.entitlementAllocations?.forEach((allocation) => {
      if (allocation.kidId) ids.add(allocation.kidId);
    });
    return Array.from(ids);
  }

  private selectFirstAvailableKid() {
    const first = this.getAvailableKids()[0];
    this.selectedKidIds = first ? [first.id] : [];
  }

  isTrialVisit(checkinId: number): boolean {
    return this.activeCheckins.some((row) => this.getCheckinId(row) === checkinId && row.visitType === 'COMPLIMENTARY_TRIAL');
  }

  checkoutButtonLabel(checkinId: number) {
    return this.isTrialVisit(checkinId) && this.conversionOutcomes[checkinId] === 'PURCHASED' && !this.completedPurchaseIds[checkinId]
      ? 'Purchase package and check out'
      : 'Check out';
  }

  getTrialEntitlementId(checkinId: number): number | undefined {
    const row = this.activeCheckins.find((active) => this.getCheckinId(active) === checkinId);
    return row?.entitlementAllocations?.find((allocation) => allocation.entitlementType === 'COMPLIMENTARY_TRIAL')?.entitlementId;
  }

  performCheckin() {
    if (!this.customer || this.selectedKidIds.length === 0) {
      this.toast.error('Select at least one child before checking in.');
      return;
    }
    const alreadyCheckedIn = this.selectedKidIds.filter((kidId) => this.isKidCheckedIn(kidId));
    if (alreadyCheckedIn.length) {
      this.toast.error('One or more selected children are already checked in.');
      return;
    }
    if (this.visitType === 'COMPLIMENTARY_TRIAL' && !this.selectedEntitlementId) {
      this.toast.error('Select an active trial entitlement before checking in.');
      return;
    }
    this.loading = true;
    this.cdr.detectChanges();
    this.checkinSvc
      .checkIn({
        customerId: this.customer.id,
        kidIds: this.selectedKidIds,
        visitType: this.visitType,
        entitlementId: this.selectedEntitlementId,
      })
      .subscribe({
        next: (res: any) => {
          const resultId = res?.id ?? res?.checkinId ?? res?.data?.id ?? res?.data?.checkinId;
          this.checkinIdToCheckout = resultId;
          if (resultId && this.customer) {
            const checkedInKids = (this.customer.kids ?? []).filter((kid) => this.selectedKidIds.includes(kid.id));
            this.upsertCachedActiveCheckin({
              ...res,
              checkinId: resultId,
              customerId: this.customer.id,
              parentName: res?.parentName ?? this.customer.parentName,
              phoneNumber: res?.phoneNumber ?? this.customer.phoneNumber,
              kids: Array.isArray(res?.kids) ? res.kids : checkedInKids,
              kidsCount: res?.kidsCount ?? checkedInKids.length,
              sessionBalance: res?.sessionBalance ?? this.customer.globalSessionBalance,
              checkinTime: res?.checkinTime ?? new Date().toISOString(),
              status: res?.status ?? 'ACTIVE',
              visitType: res?.visitType ?? this.visitType,
              entitlementAllocations: res?.entitlementAllocations,
            });
          }
          this.toast.success('Checked in successfully');
          this.selectedKidIds = [];
          this.selectFirstAvailableKid();
          this.loading = false;
          this.cdr.detectChanges();
          this.loadActiveCheckins();
        },
        error: (err: any) => {
          this.toast.error(err?.error?.message || err?.message || 'Check-in failed');
          this.loading = false;
          this.cdr.detectChanges();
        },
      });
  }

  performCheckout(checkinId = this.checkinIdToCheckout) {
    if (!checkinId) {
      this.toast.error('No active check-in found to checkout.');
      return;
    }
    if (this.hasSessionItems(checkinId)) {
      this.openCheckoutInvoice(checkinId);
      return;
    }
    this.ensureCheckoutForm(checkinId);
    if (
      this.isTrialVisit(checkinId) &&
      this.conversionOutcomes[checkinId] !== 'PURCHASED' &&
      !this.conversionReasons[checkinId]
    ) {
      this.toast.error('Select a reason before completing trial checkout.');
      return;
    }
    if (this.isTrialVisit(checkinId) && this.conversionOutcomes[checkinId] === 'PURCHASED' && !this.completedPurchaseIds[checkinId]) {
      const packageId = this.conversionPackageIds[checkinId];
      if (!packageId) {
        this.toast.error('Select a package before recording a trial conversion.');
        return;
      }
      this.createConversionPurchase(checkinId, packageId);
      return;
    }
    this.completeCheckout(checkinId, this.completedPurchaseIds[checkinId]);
  }

  private openCheckoutInvoice(checkinId: number) {
    this.loading = true;
    this.inventoryApi.createCheckoutDraft(checkinId).subscribe({
      next: invoice => {
        this.loading = false;
        this.router.navigate(['/admin/invoices/new'], {
          queryParams: { invoiceId: invoice.id, completeCheckout: true, checkoutNotes: this.checkoutNotes[checkinId]?.trim() || undefined },
        });
      },
      error: err => {
        this.loading = false;
        this.toast.error(err?.error?.message || err?.message || 'Unable to prepare the checkout invoice.');
        this.cdr.detectChanges();
      },
    });
  }

  private createConversionPurchase(checkinId: number, packageId: number) {
    const active = this.activeCheckins.find((row) => this.getCheckinId(row) === checkinId);
    if (!active) {
      this.toast.error('Unable to locate the active visit for this purchase.');
      return;
    }
    this.loading = true;
    this.cdr.detectChanges();
    const payload: PurchaseRequest = {
      customerId: active.customerId,
      packageId,
      paymentMode: this.conversionPaymentModes[checkinId] ?? 'UPI',
      paymentReference: this.conversionReferences[checkinId]?.trim() || undefined,
      sourceCheckinId: checkinId,
      sourceTrialEntitlementId: this.getTrialEntitlementId(checkinId),
      purchaseContext: 'TRIAL_CHECKOUT',
    };
    const idempotencyKey = this.conversionPurchaseKeys[checkinId]
      ?? (this.conversionPurchaseKeys[checkinId] = globalThis.crypto?.randomUUID?.() ?? `trial-purchase-${checkinId}-${Date.now()}`);
    this.api.createPurchase(payload, idempotencyKey).subscribe({
      next: (purchase) => {
        delete this.conversionPurchaseKeys[checkinId];
        this.completedPurchaseIds[checkinId] = purchase.id;
        this.writePendingPurchases();
        this.completeCheckout(checkinId, purchase.id);
      },
      error: (err: any) => {
        this.toast.error(err?.error?.message || err?.message || 'Package purchase failed. The visit remains active.');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  private completeCheckout(checkinId: number, purchaseId?: number) {
    this.loading = true;
    this.cdr.detectChanges();
    this.checkinSvc
      .checkOut(checkinId, this.checkoutPayload(checkinId, purchaseId))
      .subscribe({
      next: (res) => {
        this.toast.success('Checked out successfully');
        delete this.checkoutExtraCharges[checkinId];
        delete this.checkoutNotes[checkinId];
        delete this.completedPurchaseIds[checkinId];
        this.writePendingPurchases();
        this.removeCachedActiveCheckin(checkinId);
        if (this.checkinIdToCheckout === checkinId) {
          this.checkinIdToCheckout = undefined;
        }
        this.activeCheckins = this.activeCheckins.filter((row) => this.getCheckinId(row) !== checkinId);
        this.writeCachedActiveCheckins(this.activeCheckins);
        this.syncLoadedCustomerCheckoutState();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.toast.error(err?.error?.message || err?.message || 'Checkout failed');
        this.loading = false;
        this.cdr.detectChanges();
      },
      });
  }

  cancelCheckin(checkinId: number) {
    const reason = window.prompt('Reason for cancelling this check-in?')?.trim();
    if (!reason) {
      this.toast.error('Cancellation reason is required.');
      return;
    }
    this.loading = true;
    this.cdr.detectChanges();
    this.checkinSvc.cancelCheckin(checkinId, reason).subscribe({
      next: () => {
        this.toast.success('Check-in cancelled.');
        this.removeCachedActiveCheckin(checkinId);
        delete this.completedPurchaseIds[checkinId];
        this.writePendingPurchases();
        this.activeCheckins = this.activeCheckins.filter((row) => this.getCheckinId(row) !== checkinId);
        this.writeCachedActiveCheckins(this.activeCheckins);
        this.syncLoadedCustomerCheckoutState();
        this.loading = false;
        this.cdr.detectChanges();
        this.loadActiveCheckins();
      },
      error: (err) => {
        this.toast.error(err?.error?.message || err?.message || 'Unable to cancel check-in.');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  private checkoutPayload(checkinId: number, purchaseId?: number): CheckoutRequest {
    const payload: CheckoutRequest = {
      extraCharges: this.checkoutExtraCharges[checkinId] ?? undefined,
      checkoutNotes: this.checkoutNotes[checkinId]?.trim() || undefined,
    };
    if (this.isTrialVisit(checkinId)) {
      payload.conversionOutcome = this.conversionOutcomes[checkinId] ?? 'FOLLOW_UP_REQUIRED';
      payload.conversionReason = this.conversionReasons[checkinId];
      payload.purchaseId = purchaseId;
    }
    return payload;
  }
}
