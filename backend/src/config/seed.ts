import bcrypt from 'bcryptjs';
import { Categoria } from '../models/Categoria.model.js';
import { Existencia } from '../models/Existencia.model.js';
import { Producto } from '../models/Producto.model.js';
import { Sucursal } from '../models/Sucursal.model.js';
import { Usuario } from '../models/Usuario.model.js';
import { CondicionVenta, EstadoCuenta, EstadoProducto, Rol } from '../types/enums.js';
import { connectDatabase, disconnectDatabase } from './db.js';
import { BUSINESS_CONSTANTS } from './env.js';

const runSeed = async (): Promise<void> => {
  await connectDatabase();
  console.log('[SEED] Iniciando carga de datos de prueba...');

  // 1. Sucursales
  const sucursalCentro = await Sucursal.findOneAndUpdate(
    { nombre: 'Sucursal Centro' },
    {
      nombre: 'Sucursal Centro',
      direccion: '4ta Calle Poniente #120, Centro Histórico',
      municipio: 'San Miguel',
      telefono: '2661-1010',
      horario: 'Lunes a Sábado 7:00 a. m. - 9:00 p. m. | Domingos y festivos 8:00 a. m. - 6:00 p. m.',
      latitud: 13.4834,
      longitud: -88.1833,
      activa: true,
    },
    { upsert: true, new: true },
  );

  const sucursalNorte = await Sucursal.findOneAndUpdate(
    { nombre: 'Sucursal Norte' },
    {
      nombre: 'Sucursal Norte',
      direccion: 'Avenida Roosevelt Norte #45, Plaza La Bendición',
      municipio: 'San Miguel',
      telefono: '2661-2020',
      horario: 'Lunes a Sábado 7:30 a. m. - 8:30 p. m. | Domingos y festivos 9:00 a. m. - 5:00 p. m.',
      latitud: 13.4972,
      longitud: -88.1761,
      activa: true,
    },
    { upsert: true, new: true },
  );

  // 2. Usuarios de prueba (contraseña común: Prueba123)
  const contrasenaHash = await bcrypt.hash('Prueba123', BUSINESS_CONSTANTS.BCRYPT_SALT_ROUNDS);

  await Usuario.findOneAndUpdate(
    { correo: 'admin@farmacia.local' },
    {
      nombre: 'Administrador del Sistema',
      correo: 'admin@farmacia.local',
      telefono: '7000-0001',
      contrasenaHash,
      rol: Rol.ADMIN_SISTEMA,
      estado: EstadoCuenta.ACTIVA,
      intentosFallidos: 0,
      bloqueadoHasta: null,
      codigoEmpleado: null,
      sucursalId: null,
    },
    { upsert: true, new: true },
  );

  const propietario = await Usuario.findOneAndUpdate(
    { correo: 'propietario@farmacia.local' },
    {
      nombre: 'Propietario La Bendición',
      correo: 'propietario@farmacia.local',
      telefono: '7000-0002',
      contrasenaHash,
      rol: Rol.PROPIETARIO,
      estado: EstadoCuenta.ACTIVA,
      intentosFallidos: 0,
      bloqueadoHasta: null,
      codigoEmpleado: null,
      sucursalId: null,
    },
    { upsert: true, new: true },
  );

  await Usuario.findOneAndUpdate(
    { correo: 'empleado@farmacia.local' },
    {
      nombre: 'Empleado Sucursal Centro',
      correo: 'empleado@farmacia.local',
      telefono: '7000-0003',
      contrasenaHash,
      rol: Rol.EMPLEADO,
      estado: EstadoCuenta.ACTIVA,
      intentosFallidos: 0,
      bloqueadoHasta: null,
      codigoEmpleado: 'EMP-001',
      sucursalId: sucursalCentro._id,
    },
    { upsert: true, new: true },
  );

  await Usuario.findOneAndUpdate(
    { correo: 'cliente@farmacia.local' },
    {
      nombre: 'Cliente de Prueba',
      correo: 'cliente@farmacia.local',
      telefono: '7000-0004',
      contrasenaHash,
      rol: Rol.CLIENTE,
      estado: EstadoCuenta.ACTIVA,
      intentosFallidos: 0,
      bloqueadoHasta: null,
      codigoEmpleado: null,
      sucursalId: null,
    },
    { upsert: true, new: true },
  );

  // 3. Categorías y subcategorías
  const catAnalgesicos = await Categoria.findOneAndUpdate(
    { nombre: 'Analgésicos', categoriaPadreId: null },
    { nombre: 'Analgésicos', categoriaPadreId: null, activa: true },
    { upsert: true, new: true },
  );

  const subAdultos = await Categoria.findOneAndUpdate(
    { nombre: 'Adultos', categoriaPadreId: catAnalgesicos._id },
    { nombre: 'Adultos', categoriaPadreId: catAnalgesicos._id, activa: true },
    { upsert: true, new: true },
  );

  const subInfantil = await Categoria.findOneAndUpdate(
    { nombre: 'Infantil', categoriaPadreId: catAnalgesicos._id },
    { nombre: 'Infantil', categoriaPadreId: catAnalgesicos._id, activa: true },
    { upsert: true, new: true },
  );

  const catCuidadoPersonal = await Categoria.findOneAndUpdate(
    { nombre: 'Cuidado Personal', categoriaPadreId: null },
    { nombre: 'Cuidado Personal', categoriaPadreId: null, activa: true },
    { upsert: true, new: true },
  );

  const catCuidadoInfantil = await Categoria.findOneAndUpdate(
    { nombre: 'Cuidado Infantil', categoriaPadreId: null },
    { nombre: 'Cuidado Infantil', categoriaPadreId: null, activa: true },
    { upsert: true, new: true },
  );

  const catAntibioticos = await Categoria.findOneAndUpdate(
    { nombre: 'Antibióticos', categoriaPadreId: null },
    { nombre: 'Antibióticos', categoriaPadreId: null, activa: true },
    { upsert: true, new: true },
  );

  // 4. 10 Productos publicados (7 venta libre + 3 requiere receta)
  const productosSeed = [
    {
      nombre: 'Acetaminofén',
      presentacion: '500 mg x 20 tabletas',
      descripcion: 'Analgésico y antipirético para alivio del dolor leve a moderado y fiebre.',
      componentesActivos: 'Paracetamol 500 mg',
      modoUso: 'Tomar 1 tableta cada 6 a 8 horas según necesidad. No exceder 4 g diarios.',
      contraindicaciones: 'Insuficiencia hepática grave o hipersensibilidad al paracetamol.',
      precio: 3.5,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      categoriaId: subAdultos._id,
      stockCentro: { cantidad: 45, umbralMinimo: 10 },
      stockNorte: { cantidad: 30, umbralMinimo: 10 },
    },
    {
      nombre: 'Ibuprofeno',
      presentacion: '400 mg x 10 cápsulas',
      descripcion: 'Antiinflamatorio no esteroideo para dolor muscular, dental y fiebre.',
      componentesActivos: 'Ibuprofeno 400 mg',
      modoUso: 'Tomar 1 cápsula cada 8 horas después de los alimentos.',
      contraindicaciones: 'Úlcera gástrica activa, embarazo avanzado o alergia a AINEs.',
      precio: 4.25,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      categoriaId: subAdultos._id,
      stockCentro: { cantidad: 8, umbralMinimo: 10 }, // En umbral mínimo (pocas unidades)
      stockNorte: { cantidad: 25, umbralMinimo: 10 },
    },
    {
      nombre: 'Acetaminofén Jarabe Pediátrico',
      presentacion: '120 mg/5 ml frasco 60 ml',
      descripcion: 'Alivio suave de la fiebre y malestar general en niños.',
      componentesActivos: 'Paracetamol 120 mg / 5 ml',
      modoUso: 'Administrar según peso corporal cada 6 horas con jeringa dosificadora.',
      contraindicaciones: 'Hipersensibilidad al principio activo o daño hepático.',
      precio: 5.75,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      categoriaId: subInfantil._id,
      stockCentro: { cantidad: 0, umbralMinimo: 5 }, // Agotado en Centro
      stockNorte: { cantidad: 14, umbralMinimo: 5 },
    },
    {
      nombre: 'Vitamina C + Zinc',
      presentacion: '1000 mg x 10 tabletas efervescentes',
      descripcion: 'Suplemento diario para fortalecer el sistema inmunológico.',
      componentesActivos: 'Ácido ascórbico 1000 mg, Zinc 10 mg',
      modoUso: 'Disolver 1 tableta en un vaso con agua una vez al día.',
      contraindicaciones: 'Antecedentes de cálculos renales por oxalato.',
      precio: 6.9,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      categoriaId: catCuidadoPersonal._id,
      stockCentro: { cantidad: 22, umbralMinimo: 8 },
      stockNorte: { cantidad: 18, umbralMinimo: 8 },
    },
    {
      nombre: 'Alcohol Gel Antiséptico',
      presentacion: '70% frasco 250 ml',
      descripcion: 'Desinfectante de manos con glicerina hidratante de secado rápido.',
      componentesActivos: 'Alcohol etílico 70%, glicerina',
      modoUso: 'Aplicar una pequeña cantidad en las manos y frotar hasta secar.',
      contraindicaciones: 'Uso externo únicamente. No aplicar en heridas abiertas.',
      precio: 2.8,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      categoriaId: catCuidadoPersonal._id,
      stockCentro: { cantidad: 60, umbralMinimo: 15 },
      stockNorte: { cantidad: 40, umbralMinimo: 15 },
    },
    {
      nombre: 'Suero Oral Hidratante',
      presentacion: 'Sabor fresa botella 500 ml',
      descripcion: 'Solución de rehidratación oral con electrolitos esenciales.',
      componentesActivos: 'Sodio, Potasio, Cloruro, Dextrosa',
      modoUso: 'Beber frío a pequeños sorbos durante episodios de deshidratación.',
      contraindicaciones: 'Obstrucción intestinal o insuficiencia renal severa.',
      precio: 2.25,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      categoriaId: catCuidadoInfantil._id,
      stockCentro: { cantidad: 35, umbralMinimo: 10 },
      stockNorte: { cantidad: 28, umbralMinimo: 10 },
    },
    {
      nombre: 'Crema Protectora para Rozaduras',
      presentacion: 'Óxido de zinc 100 g',
      descripcion: 'Protege y calma la piel sensible del bebé contra irritaciones.',
      componentesActivos: 'Óxido de zinc 15%, Pantenol',
      modoUso: 'Aplicar una capa fina en la zona limpia y seca en cada cambio de pañal.',
      contraindicaciones: 'Hipersensibilidad a alguno de los componentes.',
      precio: 7.4,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      categoriaId: catCuidadoInfantil._id,
      stockCentro: { cantidad: 16, umbralMinimo: 6 },
      stockNorte: { cantidad: 12, umbralMinimo: 6 },
    },
    {
      nombre: 'Amoxicilina',
      presentacion: '500 mg x 21 cápsulas',
      descripcion: 'Antibiótico betalactámico de amplio espectro para infecciones bacterianas.',
      componentesActivos: 'Amoxicilina trihidrato 500 mg',
      modoUso: 'Según prescripción médica estricta. Completar el ciclo indicado.',
      contraindicaciones: 'Alergia a las penicilinas o cefalosporinas.',
      precio: 9.5,
      condicionVenta: CondicionVenta.REQUIERE_RECETA,
      categoriaId: catAntibioticos._id,
      stockCentro: { cantidad: 20, umbralMinimo: 8 },
      stockNorte: { cantidad: 15, umbralMinimo: 8 },
    },
    {
      nombre: 'Azitromicina',
      presentacion: '500 mg x 3 tabletas',
      descripcion: 'Antibiótico macrólido para infecciones respiratorias y de piel.',
      componentesActivos: 'Azitromicina dihidrato 500 mg',
      modoUso: 'Tomar según indicación médica, generalmente 1 tableta al día por 3 días.',
      contraindicaciones: 'Hipersensibilidad a macrólidos o alteraciones hepáticas graves.',
      precio: 11.2,
      condicionVenta: CondicionVenta.REQUIERE_RECETA,
      categoriaId: catAntibioticos._id,
      stockCentro: { cantidad: 12, umbralMinimo: 5 },
      stockNorte: { cantidad: 9, umbralMinimo: 5 },
    },
    {
      nombre: 'Ciprofloxacino',
      presentacion: '500 mg x 10 tabletas',
      descripcion: 'Antibiótico fluoroquinolona indicado bajo evaluación médica.',
      componentesActivos: 'Ciprofloxacino clorhidrato 500 mg',
      modoUso: 'Administrar estrictamente bajo receta y supervisión médica.',
      contraindicaciones: 'Embarazo, lactancia, menores de 18 años o alergia a quinolonas.',
      precio: 8.75,
      condicionVenta: CondicionVenta.REQUIERE_RECETA,
      categoriaId: catAntibioticos._id,
      stockCentro: { cantidad: 15, umbralMinimo: 6 },
      stockNorte: { cantidad: 10, umbralMinimo: 6 },
    },
  ];

  for (const item of productosSeed) {
    const producto = await Producto.findOneAndUpdate(
      { nombre: item.nombre, presentacion: item.presentacion },
      {
        nombre: item.nombre,
        presentacion: item.presentacion,
        descripcion: item.descripcion,
        componentesActivos: item.componentesActivos,
        modoUso: item.modoUso,
        contraindicaciones: item.contraindicaciones,
        precio: item.precio,
        condicionVenta: item.condicionVenta,
        estado: EstadoProducto.PUBLICADO,
        categoriaId: item.categoriaId,
        imagenes: [],
        creadoPor: propietario._id,
      },
      { upsert: true, new: true },
    );

    await Existencia.findOneAndUpdate(
      { productoId: producto._id, sucursalId: sucursalCentro._id },
      {
        productoId: producto._id,
        sucursalId: sucursalCentro._id,
        cantidad: item.stockCentro.cantidad,
        reservada: 0,
        umbralMinimo: item.stockCentro.umbralMinimo,
      },
      { upsert: true, new: true },
    );

    await Existencia.findOneAndUpdate(
      { productoId: producto._id, sucursalId: sucursalNorte._id },
      {
        productoId: producto._id,
        sucursalId: sucursalNorte._id,
        cantidad: item.stockNorte.cantidad,
        reservada: 0,
        umbralMinimo: item.stockNorte.umbralMinimo,
      },
      { upsert: true, new: true },
    );
  }

  console.log('[SEED] Datos iniciales cargados correctamente (2 sucursales, 4 usuarios, 6 categorías, 10 productos).');
  await disconnectDatabase();
};

runSeed().catch(async (error) => {
  console.error('[SEED] Error al ejecutar seed:', error);
  await disconnectDatabase();
  process.exit(1);
});
