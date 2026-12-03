import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { AppError } from '../middlewares/error.middleware.js';
import { Categoria } from '../models/Categoria.model.js';
import { EventoConsulta } from '../models/EventoConsulta.model.js';
import { Producto } from '../models/Producto.model.js';
import { Sucursal } from '../models/Sucursal.model.js';

export interface ReportBranchOptionDTO {
  id: string;
  nombre: string;
  municipio: string;
}

export interface TopReportItemDTO {
  posicion: number;
  productoId: string;
  productoNombre: string;
  presentacion: string;
  categoriaNombre: string;
  totalConsultas: number;
  porcentaje: number;
}

export interface TopProductsReportFiltersDTO {
  branchId: string | null;
  branchName: string;
  from: string;
  to: string;
}

export interface TopProductsReportDTO {
  message: string | null;
  filters: TopProductsReportFiltersDTO;
  generatedAt: string;
  totalConsultasTop10: number;
  items: TopReportItemDTO[];
  branches: ReportBranchOptionDTO[];
}

export interface ValidatedReportPeriod {
  startDate: Date;
  endDate: Date;
  fromLabel: string;
  toLabel: string;
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EL_SALVADOR_OFFSET_MS = 6 * 60 * 60 * 1000;

const getElSalvadorDateString = (date: Date): string => {
  const shifted = new Date(date.getTime() - EL_SALVADOR_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatGenerationDate = (iso: string): string => {
  return new Date(iso).toLocaleString('es-SV', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/El_Salvador',
  });
};

const parseCalendarDateOnly = (raw: string, bound: 'start' | 'end'): Date | null => {
  const [yStr, mStr, dStr] = raw.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  const suffix = bound === 'start' ? 'T00:00:00.000-06:00' : 'T23:59:59.999-06:00';
  return new Date(`${raw}${suffix}`);
};

/**
 * Valida el período de reporte exigiendo:
 * - Fechas válidas (from y to)
 * - inicio <= fin
 * - fin <= hoy (zona America/El_Salvador)
 */
export const validateReportPeriod = (
  fromRaw?: string,
  toRaw?: string,
  now = new Date(),
): ValidatedReportPeriod => {
  const from = (fromRaw ?? '').trim();
  const to = (toRaw ?? '').trim();

  if (!from || !to) {
    throw new AppError('Período inválido: debes indicar fecha de inicio y fecha de fin.', 400);
  }

  const startDate = DATE_ONLY_REGEX.test(from)
    ? parseCalendarDateOnly(from, 'start')
    : new Date(from);
  const endDate = DATE_ONLY_REGEX.test(to) ? parseCalendarDateOnly(to, 'end') : new Date(to);

  if (
    !startDate ||
    !endDate ||
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime())
  ) {
    throw new AppError('Período inválido: verifica el formato de las fechas.', 400);
  }

  const todaySv = getElSalvadorDateString(now);
  const endOfToday = new Date(`${todaySv}T23:59:59.999-06:00`);

  if (startDate.getTime() > endDate.getTime()) {
    throw new AppError(
      'Período inválido: la fecha de inicio no puede ser posterior a la fecha de fin.',
      400,
    );
  }

  if (endDate.getTime() > endOfToday.getTime()) {
    throw new AppError('Período inválido: la fecha de fin no puede ser posterior a hoy.', 400);
  }

  return {
    startDate,
    endDate,
    fromLabel: DATE_ONLY_REGEX.test(from) ? from : getElSalvadorDateString(startDate),
    toLabel: DATE_ONLY_REGEX.test(to) ? to : getElSalvadorDateString(endDate),
  };
};

const buildCategoryLabels = async (): Promise<Map<string, string>> => {
  const categories = await Categoria.find().select('nombre categoriaPadreId').lean();
  const byId = new Map(categories.map((cat) => [cat._id.toString(), cat]));
  const labels = new Map<string, string>();

  for (const cat of categories) {
    const parentId = cat.categoriaPadreId ? cat.categoriaPadreId.toString() : null;
    const parent = parentId ? byId.get(parentId) : undefined;
    labels.set(cat._id.toString(), parent ? `${parent.nombre} / ${cat.nombre}` : cat.nombre);
  }
  return labels;
};

export const getTopConsultedProductsReport = async (params: {
  branchId?: string;
  from?: string;
  to?: string;
  now?: Date;
}): Promise<TopProductsReportDTO> => {
  const now = params.now ?? new Date();
  const period = validateReportPeriod(params.from, params.to, now);

  const rawBranchId = (params.branchId ?? '').trim();
  const normalizedBranchId =
    rawBranchId && rawBranchId.toLowerCase() !== 'all' ? rawBranchId : null;

  const sucursales = await Sucursal.find({ activa: true })
    .sort({ nombre: 1 })
    .select('nombre municipio')
    .lean();

  const branches: ReportBranchOptionDTO[] = sucursales.map((branch) => ({
    id: branch._id.toString(),
    nombre: branch.nombre,
    municipio: branch.municipio,
  }));

  let branchName = 'Todas las sucursales';
  if (normalizedBranchId) {
    if (!mongoose.Types.ObjectId.isValid(normalizedBranchId)) {
      throw new AppError('El identificador de sucursal no es válido.', 400);
    }
    const foundBranch = await Sucursal.findById(normalizedBranchId).select('nombre').lean();
    if (!foundBranch) {
      throw new AppError('La sucursal seleccionada no existe.', 404);
    }
    branchName = foundBranch.nombre;
  }

  const matchStage: Record<string, unknown> = {
    fechaHora: {
      $gte: period.startDate,
      $lte: period.endDate,
    },
  };

  if (normalizedBranchId) {
    matchStage.sucursalId = new mongoose.Types.ObjectId(normalizedBranchId);
  }

  const aggregated = await EventoConsulta.aggregate<{
    _id: mongoose.Types.ObjectId;
    totalConsultas: number;
  }>([
    { $match: matchStage },
    {
      $group: {
        _id: '$productoId',
        totalConsultas: { $sum: 1 },
      },
    },
    { $sort: { totalConsultas: -1, _id: 1 } },
    { $limit: 10 },
  ]);

  const generatedAt = now.toISOString();

  if (aggregated.length === 0) {
    return {
      message: 'No hay consultas en ese período.',
      filters: {
        branchId: normalizedBranchId,
        branchName,
        from: period.fromLabel,
        to: period.toLabel,
      },
      generatedAt,
      totalConsultasTop10: 0,
      items: [],
      branches,
    };
  }

  const productIds = aggregated.map((row) => row._id);
  const [productos, categoryLabels] = await Promise.all([
    Producto.find({ _id: { $in: productIds } })
      .select('nombre presentacion categoriaId')
      .lean(),
    buildCategoryLabels(),
  ]);

  const productMap = new Map(productos.map((prod) => [prod._id.toString(), prod]));
  const totalConsultasTop10 = aggregated.reduce((acc, row) => acc + row.totalConsultas, 0);

  const items: TopReportItemDTO[] = aggregated.map((row, index) => {
    const prodId = row._id.toString();
    const prod = productMap.get(prodId);
    const catId = prod?.categoriaId ? prod.categoriaId.toString() : '';

    return {
      posicion: index + 1,
      productoId: prodId,
      productoNombre: prod?.nombre ?? 'Producto no disponible',
      presentacion: prod?.presentacion ?? '—',
      categoriaNombre: categoryLabels.get(catId) ?? 'Sin categoría',
      totalConsultas: row.totalConsultas,
      porcentaje:
        totalConsultasTop10 > 0
          ? Math.round((row.totalConsultas / totalConsultasTop10) * 1000) / 10
          : 0,
    };
  });

  return {
    message: null,
    filters: {
      branchId: normalizedBranchId,
      branchName,
      from: period.fromLabel,
      to: period.toLabel,
    },
    generatedAt,
    totalConsultasTop10,
    items,
    branches,
  };
};

// ============================================================================
// Exportación real a PDF (pdfkit) y Excel (exceljs)
// ============================================================================

export const generateTopProductsPdfBuffer = (report: TopProductsReportDTO): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'LETTER' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Encabezado
    doc
      .rect(45, 40, 522, 62)
      .fill('#153502');
    doc
      .fillColor('#A0E870')
      .font('Helvetica-Bold')
      .fontSize(18)
      .text('Farmacia La Bendición', 60, 52);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica')
      .fontSize(11)
      .text('Reporte Top 10 — Productos más consultados', 60, 76);

    // Metadatos y filtros aplicados
    doc
      .fillColor('#1A1C2E')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('Filtros aplicados y datos de generación', 45, 118);

    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#374151')
      .text(`Sucursal: ${report.filters.branchName}`, 45, 134)
      .text(`Período: ${report.filters.from} al ${report.filters.to}`, 45, 148)
      .text(`Fecha de generación: ${formatGenerationDate(report.generatedAt)}`, 45, 162)
      .text(`Total de consultas (Top 10): ${report.totalConsultasTop10}`, 45, 176);

    // Tabla
    let y = 204;
    doc.rect(45, y, 522, 24).fill('#E7F9DC');
    doc.fillColor('#153502').font('Helvetica-Bold').fontSize(9.5);
    doc.text('#', 52, y + 7, { width: 24 });
    doc.text('Producto', 78, y + 7, { width: 170 });
    doc.text('Presentación', 252, y + 7, { width: 115 });
    doc.text('Categoría', 370, y + 7, { width: 105 });
    doc.text('Consultas', 478, y + 7, { width: 45, align: 'right' });
    doc.text('%', 526, y + 7, { width: 34, align: 'right' });

    y += 28;
    doc.font('Helvetica').fontSize(9);

    for (const item of report.items) {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }

      if (item.posicion % 2 === 0) {
        doc.rect(45, y - 4, 522, 22).fill('#F8FAFC');
      }

      doc.fillColor('#1A1C2E');
      doc.text(String(item.posicion), 52, y, { width: 24 });
      doc.text(item.productoNombre, 78, y, { width: 170, ellipsis: true });
      doc.text(item.presentacion, 252, y, { width: 115, ellipsis: true });
      doc.text(item.categoriaNombre, 370, y, { width: 105, ellipsis: true });
      doc.font('Helvetica-Bold').text(String(item.totalConsultas), 478, y, {
        width: 45,
        align: 'right',
      });
      doc.font('Helvetica').text(`${item.porcentaje.toFixed(1)}%`, 526, y, {
        width: 34,
        align: 'right',
      });

      y += 24;
    }

    // Línea de cierre
    doc
      .moveTo(45, y + 4)
      .lineTo(567, y + 4)
      .strokeColor('#DFE5EA')
      .stroke();

    doc
      .fillColor('#153502')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(`Total acumulado Top 10: ${report.totalConsultasTop10} consultas`, 45, y + 14, {
        align: 'right',
        width: 522,
      });

    doc.end();
  });
};

export const generateTopProductsExcelBuffer = async (
  report: TopProductsReportDTO,
): Promise<Buffer> => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Farmacia La Bendición';
  workbook.created = new Date(report.generatedAt);

  const sheet = workbook.addWorksheet('Top 10 Consultados');

  sheet.columns = [
    { key: 'posicion', width: 10 },
    { key: 'productoNombre', width: 32 },
    { key: 'presentacion', width: 24 },
    { key: 'categoriaNombre', width: 26 },
    { key: 'totalConsultas', width: 18 },
    { key: 'porcentaje', width: 16 },
  ];

  // Título
  sheet.mergeCells('A1:F1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = 'Farmacia La Bendición — Reporte Top 10 Productos Más Consultados';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF153502' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(1).height = 28;

  // Metadatos
  sheet.addRow(['Sucursal:', report.filters.branchName]);
  sheet.addRow(['Período:', `${report.filters.from} al ${report.filters.to}`]);
  sheet.addRow(['Fecha de generación:', formatGenerationDate(report.generatedAt)]);
  sheet.addRow([]);

  for (const rowIdx of [2, 3, 4]) {
    sheet.getCell(`A${rowIdx}`).font = { bold: true };
  }

  // Encabezado de tabla
  const headerRow = sheet.addRow([
    'Posición',
    'Producto',
    'Presentación',
    'Categoría',
    'Consultas',
    '% Top 10',
  ]);
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF153502' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7F9DC' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFDFE5EA' } },
      bottom: { style: 'thin', color: { argb: 'FFDFE5EA' } },
      left: { style: 'thin', color: { argb: 'FFDFE5EA' } },
      right: { style: 'thin', color: { argb: 'FFDFE5EA' } },
    };
  });

  // Filas de datos
  for (const item of report.items) {
    const row = sheet.addRow([
      item.posicion,
      item.productoNombre,
      item.presentacion,
      item.categoriaNombre,
      item.totalConsultas,
      item.porcentaje / 100,
    ]);
    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(5).alignment = { horizontal: 'right' };
    row.getCell(6).numFmt = '0.0%';
    row.getCell(6).alignment = { horizontal: 'right' };
    row.eachCell((cell) => {
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFDFE5EA' } },
      };
    });
  }

  // Fila total
  const totalRow = sheet.addRow([
    '',
    'Total acumulado Top 10',
    '',
    '',
    report.totalConsultasTop10,
    1,
  ]);
  totalRow.font = { bold: true };
  totalRow.getCell(5).alignment = { horizontal: 'right' };
  totalRow.getCell(6).numFmt = '0.0%';
  totalRow.getCell(6).alignment = { horizontal: 'right' };

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(rawBuffer);
};

export const exportTopConsultedProductsReport = async (params: {
  branchId?: string;
  from?: string;
  to?: string;
  format: 'pdf' | 'xlsx';
}): Promise<{
  buffer: Buffer;
  contentType: string;
  fileName: string;
}> => {
  const report = await getTopConsultedProductsReport({
    branchId: params.branchId,
    from: params.from,
    to: params.to,
  });

  if (report.items.length === 0) {
    throw new AppError('No hay consultas en ese período.', 404);
  }

  const baseName = `reporte-top10-${report.filters.from}_a_${report.filters.to}`;

  if (params.format === 'pdf') {
    const buffer = await generateTopProductsPdfBuffer(report);
    return {
      buffer,
      contentType: 'application/pdf',
      fileName: `${baseName}.pdf`,
    };
  }

  const buffer = await generateTopProductsExcelBuffer(report);
  return {
    buffer,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    fileName: `${baseName}.xlsx`,
  };
};
