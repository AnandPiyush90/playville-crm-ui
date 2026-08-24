import { Directive, HostListener } from '@angular/core';

@Directive({
  selector: 'input[type=date], input[type=time]',
  standalone: true,
})
export class NativeToggleDirective {
  @HostListener('pointerdown', ['$event'])
  onPointerDown(event: Event) {
    const input = event.target as HTMLInputElement;
    try {
      input.showPicker?.();
    } catch {
      /* picker already open or not supported */
    }
  }
}
