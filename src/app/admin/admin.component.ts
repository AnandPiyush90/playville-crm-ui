import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, RouterOutlet } from '@angular/router';
import { SidebarComponent } from './sidebar.component';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, RouterModule, SidebarComponent, RouterOutlet],
  template: `
    <div class="admin-shell">
      <button class="mobile-nav-toggle" type="button" (click)="toggleNav()" [attr.aria-expanded]="navOpen" aria-label="Toggle navigation">{{ navOpen ? 'Close' : 'Menu' }}</button>
      <div class="nav-backdrop" *ngIf="navOpen" (click)="closeNav()"></div>
      <app-sidebar class="admin-sidebar" [class.open]="navOpen"></app-sidebar>
      <!-- Handlers must not return false: Angular calls preventDefault() when a listener expression
           evaluates to false, which would cancel every checkbox/radio click inside the page. -->
      <main class="admin-main" (click)="closeNav()">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [
    `
      .admin-shell {
        display: flex;
        min-height: 100vh;
        background:
          radial-gradient(circle at 18% 8%, var(--wash-blue), transparent 28rem),
          radial-gradient(circle at 82% 12%, var(--wash-yellow), transparent 24rem),
          var(--app-bg);
        color: var(--text);
      }
      .admin-sidebar {
        width: 260px;
        border-right: 1px solid var(--border);
        background: var(--sidebar-bg);
        backdrop-filter: blur(18px);
        position: sticky;
        top: 0;
        height: 100vh;
        overflow: auto;
      }
      .admin-main {
        flex: 1;
        padding: 1.25rem;
        min-width: 0;
      }
      .mobile-nav-toggle, .nav-backdrop { display: none; }
      @media (max-width: 900px) {
        .admin-shell { display: block; }
        .admin-sidebar {
          position: fixed; left: 0; top: 0; bottom: 0; z-index: 1001;
          width: min(19rem, 86vw); height: 100dvh; transform: translateX(-105%);
          transition: transform 180ms ease; box-shadow: var(--shadow-card);
        }
        .admin-sidebar.open { transform: translateX(0); }
        .admin-main { padding: 4.25rem 1rem 1rem; width: 100%; overflow: hidden; }
        .mobile-nav-toggle {
          display: inline-flex; position: fixed; top: .75rem; left: .75rem; z-index: 1002;
          min-height: 2.6rem; align-items: center; justify-content: center; padding: .55rem .9rem;
          border: 1px solid var(--border); border-radius: var(--radius-control); background: var(--surface);
          color: var(--text-strong); font: inherit; font-weight: 800; box-shadow: var(--shadow-card);
        }
        .nav-backdrop { display: block; position: fixed; inset: 0; z-index: 1000; background: rgba(8, 15, 28, .55); }
      }
      @media (max-width: 480px) { .admin-main { padding-inline: .75rem; } }
    `,
  ],
})
export class AdminComponent {
  navOpen = false;

  toggleNav(): void {
    this.navOpen = !this.navOpen;
  }

  closeNav(): void {
    this.navOpen = false;
  }
}
