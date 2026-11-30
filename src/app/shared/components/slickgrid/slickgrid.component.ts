import { AfterViewInit, Component, ElementRef, Input, OnDestroy, ViewChild } from '@angular/core';
import { AngularSlickgridModule, Column, GridOption } from 'angular-slickgrid';

@Component({
  selector: 'app-slickgrid',
  standalone: true,
  imports: [AngularSlickgridModule],
  template: `
    <div class="slickgrid-wrapper" [class.pagination-at-top]="paginationPosition === 'top'">
      <div #paginationHost class="slickgrid-pagination-top"></div>
      <div class="slickgrid-body-container" [attr.id]="gridId + '-body'">
        <angular-slickgrid
          [gridId]="gridId"
          [columnDefinitions]="columnDefinitions"
          [gridOptions]="gridOptions"
          [dataset]="dataset">
        </angular-slickgrid>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; height: 100%; min-width: 0; }
    .slickgrid-wrapper { width: 100%; height: 100%; min-width: 0; }
    .slickgrid-pagination-top { display: none; }
    .slickgrid-wrapper.pagination-at-top { display: flex; flex-direction: column; }
    .pagination-at-top .slickgrid-pagination-top { display: block; flex: 0 0 40px; }
    .pagination-at-top .slickgrid-body-container { flex: 1 1 auto; min-height: 0; }
    .pagination-at-top angular-slickgrid { display: block; height: 100%; min-height: 0; }
  `]
})
export class SlickgridComponent<TData extends object = Record<string, unknown>> implements AfterViewInit, OnDestroy {
  @Input({ required: true }) gridId!: string;
  @Input({ required: true }) columnDefinitions: Column<TData>[] = [];
  @Input({ required: true }) gridOptions: GridOption = {};
  @Input() dataset: TData[] = [];
  @Input() paginationPosition: 'top' | 'bottom' = 'bottom';

  @ViewChild('paginationHost', { static: true }) private paginationHost!: ElementRef<HTMLDivElement>;

  private paginationObserver?: MutationObserver;

  ngAfterViewInit(): void {
    if (this.paginationPosition !== 'top') {
      return;
    }

    this.movePaginationToTop();
    if (!this.paginationHost.nativeElement.firstElementChild) {
      this.paginationObserver = new MutationObserver(() => this.movePaginationToTop());
      const wrapper = this.paginationHost.nativeElement.parentElement;
      if (!wrapper) {
        return;
      }
      this.paginationObserver.observe(wrapper, {
        childList: true,
        subtree: true
      });
    }
  }

  ngOnDestroy(): void {
    this.paginationObserver?.disconnect();
  }

  private movePaginationToTop(): void {
    const componentElement = this.paginationHost.nativeElement.closest('app-slickgrid');
    const pagination = componentElement?.querySelector<HTMLElement>('.slick-pagination-container');
    if (pagination && pagination.parentElement !== this.paginationHost.nativeElement) {
      this.paginationHost.nativeElement.appendChild(pagination);
      this.paginationObserver?.disconnect();
    }
  }
}
