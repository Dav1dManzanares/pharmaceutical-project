import axios from 'axios';
import { http } from './http';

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

export interface TopProductsQueryParams {
  branchId?: string;
  from: string;
  to: string;
}

export const getTopProductsReport = async (
  params: TopProductsQueryParams,
): Promise<TopProductsReportDTO> => {
  const query: Record<string, string> = {
    from: params.from,
    to: params.to,
  };
  if (params.branchId) {
    query.branchId = params.branchId;
  }
  const { data } = await http.get<TopProductsReportDTO>('/reports/top-products', {
    params: query,
  });
  return data;
};

export const downloadTopProductsReport = async (
  params: TopProductsQueryParams & { format: 'pdf' | 'xlsx' },
): Promise<string> => {
  const query: Record<string, string> = {
    from: params.from,
    to: params.to,
    format: params.format,
  };
  if (params.branchId) {
    query.branchId = params.branchId;
  }

  try {
    const response = await http.get<Blob>('/reports/top-products/export', {
      params: query,
      responseType: 'blob',
    });

    const disposition = String(response.headers['content-disposition'] ?? '');
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const fileName =
      match?.[1] ?? `reporte-top10-${params.from}_a_${params.to}.${params.format}`;

    const blobUrl = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);

    return fileName;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text();
        const parsed = JSON.parse(text) as { message?: string };
        if (parsed.message) {
          throw new Error(parsed.message);
        }
      } catch (parseErr) {
        if (parseErr instanceof Error && !(parseErr instanceof SyntaxError)) {
          throw parseErr;
        }
      }
    }
    throw err;
  }
};
