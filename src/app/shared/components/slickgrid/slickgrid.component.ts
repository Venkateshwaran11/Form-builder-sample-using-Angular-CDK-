import { Component, Input } from '@angular/core';
import { AngularSlickgridModule, Column, GridOption } from 'angular-slickgrid';

@Component({
  selector: 'app-slickgrid',
  standalone: true,
  imports: [AngularSlickgridModule],
  template: `
    <angular-slickgrid
      [gridId]="gridId"
      [columnDefinitions]="columnDefinitions"
      [gridOptions]="gridOptions"
      [dataset]="dataset">
    </angular-slickgrid>
  `,
  styles: [':host { display: block; width: 100%; min-width: 0; }']
})
export class SlickgridComponent<TData extends object = Record<string, unknown>> {
  @Input({ required: true }) gridId!: string;
  @Input({ required: true }) columnDefinitions: Column<TData>[] = [];
  @Input({ required: true }) gridOptions: GridOption = {};
  @Input() dataset: TData[] = [];
}
