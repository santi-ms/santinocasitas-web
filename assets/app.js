/* ============================================================
   COMPLEJO SANTINO — Comportamiento del sitio
   ============================================================ */
(function () {
    'use strict';

    const BACKEND = 'https://hotel-santino-backend-production.up.railway.app';
    const TELEFONO = '5493756444420';
    // El cargo por mascota y el descuento por transferencia los decide el
    // sistema de gestión y vienen en la respuesta de disponibilidad. Antes
    // estaban escritos acá y quedaron viejos: la página prometía $7.000 de
    // mascota por estadía cuando el sistema cobraba por noche, y un descuento
    // de $10.000 en efectivo que el sistema no aplicaba.
    const COSTO_MASCOTA_POR_DEFECTO = 10000;

    const SECCIONES = {
        inicio:       'Inicio',
        habitaciones: 'Habitaciones',
        galeria:      'Galería',
        servicios:    'Servicios',
        reservas:     'Reservar',
        contacto:     'Contacto'
    };

    const TITULO_BASE = 'Complejo Santino — Hotel & Restobar, Ruta 14 km 683';

    const estado = {
        disponibilidad: null,
        habitacionElegida: null,
        paso: 1
    };

    const $  = (sel, raiz) => (raiz || document).querySelector(sel);
    const $$ = (sel, raiz) => Array.from((raiz || document).querySelectorAll(sel));

    /* ---------- Dinero ----------
       Nunca escribir "$" dentro de un template literal: ese signo abre la
       interpolación y desaparece del texto. Siempre pasar por acá. */
    const FORMATO_PESOS = new Intl.NumberFormat('es-AR', {
        style: 'currency', currency: 'ARS', maximumFractionDigits: 0
    });
    const pesos = (n) => FORMATO_PESOS.format(Number(n) || 0);

    /* ---------- Fechas ---------- */
    function aFecha(iso) {
        const [a, m, d] = String(iso).split('-').map(Number);
        return new Date(a, m - 1, d);
    }
    function fechaLarga(iso) {
        return aFecha(iso).toLocaleDateString('es-AR',
            { day: 'numeric', month: 'long', year: 'numeric' });
    }
    function noches(desde, hasta) {
        return Math.round((aFecha(hasta) - aFecha(desde)) / 86400000);
    }
    function isoDesdeHoy(dias) {
        const d = new Date();
        d.setDate(d.getDate() + dias);
        return d.toISOString().slice(0, 10);
    }

    /* ============================================================
       TOASTS — reemplazan los alert() del navegador
       ============================================================ */
    function toast(mensaje, tipo) {
        const cont = $('#toasts');
        if (!cont) return;
        const icono = tipo === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check';
        const el = document.createElement('div');
        el.className = 'toast';
        el.dataset.tipo = tipo || 'exito';
        el.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
        el.innerHTML = `<i class="fa-solid ${icono}" aria-hidden="true"></i><span></span>`;
        $('span', el).textContent = mensaje;
        cont.appendChild(el);
        setTimeout(() => {
            el.style.transition = 'opacity .3s';
            el.style.opacity = '0';
            setTimeout(() => el.remove(), 300);
        }, 4600);
    }

    /* ============================================================
       NAVEGACIÓN — con rutas reales, título por sección y botón Atrás
       ============================================================ */
    function mostrarSeccion(id, empujarHistorial) {
        if (!SECCIONES[id]) id = 'inicio';

        $$('.seccion').forEach(s => s.classList.toggle('activa', s.id === id));
        $$('.menu a').forEach(a => {
            const activo = a.dataset.seccion === id;
            a.setAttribute('aria-current', activo ? 'page' : 'false');
        });

        document.body.dataset.seccion = id;
        $('#hero').hidden = (id !== 'inicio');
        document.title = id === 'inicio' ? TITULO_BASE : `${SECCIONES[id]} — ${TITULO_BASE}`;

        if (empujarHistorial !== false && location.hash.slice(1) !== id) {
            history.pushState({ seccion: id }, '', '#' + id);
        }

        cerrarMenu();
        window.scrollTo({ top: 0, behavior: 'auto' });

        const titulo = $('h1, h2', $('#' + id));
        if (titulo) {
            titulo.setAttribute('tabindex', '-1');
            titulo.focus({ preventScroll: true });
        }

        if (id === 'habitaciones') cargarPreciosTarjetas();
    }

    function cerrarMenu() {
        const menu = $('#menu');
        const boton = $('#boton-menu');
        if (!menu) return;
        menu.classList.remove('abierto');
        boton.setAttribute('aria-expanded', 'false');
        boton.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
    }

    function alternarMenu() {
        const menu = $('#menu');
        const boton = $('#boton-menu');
        const abierto = menu.classList.toggle('abierto');
        boton.setAttribute('aria-expanded', String(abierto));
        boton.innerHTML = abierto
            ? '<i class="fa-solid fa-xmark" aria-hidden="true"></i>'
            : '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
    }

    /* ============================================================
       PRECIOS EN LAS TARJETAS — salen del mismo sistema de gestión
       ============================================================ */
    let preciosCargados = false;
    let preciosEnCurso = false;

    async function cargarPreciosTarjetas() {
        // Solo se bloquea si YA salió bien: si falla, el próximo ingreso reintenta.
        if (preciosCargados || preciosEnCurso) return;
        preciosEnCurso = true;

        try {
            const params = new URLSearchParams({
                checkin: isoDesdeHoy(1),
                checkout: isoDesdeHoy(2),
                huespedes: 1
            });
            const r = await fetch(`${BACKEND}/verificar-disponibilidad?${params}`,
                { headers: { Accept: 'application/json' } });
            if (!r.ok) throw new Error('HTTP ' + r.status);

            const datos = await r.json();
            const habitaciones = datos.habitaciones_disponibles || [];
            if (!habitaciones.length) throw new Error('sin datos');

            // Precio mínimo por tipo de habitación
            const minimos = {};
            habitaciones.forEach(h => {
                const t = (h.tipo || '').toLowerCase();
                if (!minimos[t] || h.precio < minimos[t]) minimos[t] = h.precio;
            });

            $$('[data-precio-tipo]').forEach(el => {
                const tipo = el.dataset.precioTipo.toLowerCase();
                const monto = minimos[tipo];
                if (!monto) { marcarPrecioNoDisponible(el); return; }
                el.dataset.estado = 'listo';
                $('.precio-monto', el).textContent = pesos(monto);
                $('.precio-desde', el).textContent = 'por noche · desde';
            });
            preciosCargados = true;
        } catch (e) {
            console.warn('No se pudieron leer los precios:', e);
            $$('[data-precio-tipo]').forEach(marcarPrecioNoDisponible);
        } finally {
            preciosEnCurso = false;
        }
    }

    function marcarPrecioNoDisponible(el) {
        el.dataset.estado = 'listo';
        $('.precio-monto', el).textContent = 'Consultar tarifa';
        $('.precio-desde', el).textContent = '';
    }

    /* ============================================================
       ASISTENTE DE RESERVA
       ============================================================ */
    function irAPaso(n) {
        estado.paso = n;
        $$('.panel-paso').forEach(p => p.classList.toggle('activo', Number(p.dataset.paso) === n));
        $$('.paso').forEach(p => {
            const num = Number(p.dataset.paso);
            p.setAttribute('aria-current', num === n ? 'step' : 'false');
            p.dataset.completo = num < n ? 'si' : 'no';
        });
        const panel = $(`.panel-paso[data-paso="${n}"]`);
        if (panel) {
            const foco = $('input, select, button, [tabindex]', panel);
            if (foco) foco.focus({ preventScroll: true });
            panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }

    function marcarError(campoId, mensaje) {
        const input = $('#' + campoId);
        const campo = input ? input.closest('.campo') : null;
        if (!campo) return;
        campo.dataset.error = 'si';
        const msj = $('.mensaje-error', campo);
        if (msj) msj.textContent = mensaje;
    }

    function limpiarErrores(raiz) {
        $$('.campo[data-error="si"]', raiz).forEach(c => (c.dataset.error = 'no'));
    }

    function validarFechas() {
        limpiarErrores($('.panel-paso[data-paso="1"]'));
        const entrada = $('#checkin').value;
        const salida = $('#checkout').value;
        let ok = true;

        if (!entrada) { marcarError('checkin', 'Elegí la fecha de llegada.'); ok = false; }
        if (!salida)  { marcarError('checkout', 'Elegí la fecha de salida.'); ok = false; }
        if (entrada && salida && noches(entrada, salida) < 1) {
            marcarError('checkout', 'La salida tiene que ser al menos un día después de la llegada.');
            ok = false;
        }
        return ok;
    }

    /* ---------- Disponibilidad ---------- */
    function mostrarAviso(tipo, titulo, cuerpo) {
        const aviso = $('#aviso-disponibilidad');
        const iconos = { exito: 'fa-circle-check', error: 'fa-circle-exclamation', cargando: 'fa-spinner girando' };
        aviso.dataset.tipo = tipo;
        aviso.className = 'aviso visible';
        aviso.innerHTML =
            `<i class="fa-solid ${iconos[tipo]} aviso-icono" aria-hidden="true"></i>
             <div><h3></h3><p></p></div>`;
        $('h3', aviso).textContent = titulo;
        $('p', aviso).textContent = cuerpo || '';
    }

    function ocultarAviso() {
        const aviso = $('#aviso-disponibilidad');
        aviso.className = 'aviso';
        aviso.innerHTML = '';
    }

    async function verificarDisponibilidad() {
        if (!validarFechas()) return;

        const entrada = $('#checkin').value;
        const salida = $('#checkout').value;
        const huespedes = Number($('#guests').value);

        const boton = $('#boton-verificar');
        boton.disabled = true;
        boton.innerHTML = '<i class="fa-solid fa-spinner girando" aria-hidden="true"></i> Consultando…';
        mostrarAviso('cargando', 'Consultando disponibilidad…', 'Estamos preguntándole al sistema del hotel.');
        $('#opciones-habitacion').innerHTML = '';

        try {
            const params = new URLSearchParams({ checkin: entrada, checkout: salida, huespedes });
            const r = await fetch(`${BACKEND}/verificar-disponibilidad?${params}`,
                { headers: { Accept: 'application/json' } });
            if (!r.ok) throw new Error('HTTP ' + r.status);

            const datos = await r.json();
            estado.disponibilidad = datos;
            estado.habitacionElegida = null;

            if (datos.disponible) {
                mostrarOpciones(datos, entrada, salida, huespedes);
                irAPaso(2);
            } else {
                mostrarSinLugar(entrada, salida, huespedes);
            }
        } catch (e) {
            console.error('Error al verificar disponibilidad:', e);
            mostrarAviso('error', 'No pudimos consultar la disponibilidad',
                'Puede ser un problema de conexión. Probá de nuevo o escribinos por WhatsApp y lo vemos al momento.');
            $('#opciones-habitacion').innerHTML =
                `<a class="boton boton-whatsapp" href="${enlaceWhatsApp(
                    `Hola! Quise reservar por la web del ${entrada} al ${salida} para ${huespedes} huésped(es) y no me cargó la disponibilidad. ¿Me ayudan?`
                 )}" target="_blank" rel="noopener">
                    <i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Consultar por WhatsApp
                 </a>`;
        } finally {
            boton.disabled = false;
            boton.innerHTML = '<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i> Ver disponibilidad';
        }
    }

    function mostrarOpciones(datos, entrada, salida, huespedes) {
        const n = noches(entrada, salida);
        const libres = datos.habitaciones_disponibles || [];

        mostrarAviso('exito',
            `Hay lugar para tus fechas`,
            `${n} ${n === 1 ? 'noche' : 'noches'}, ${huespedes} ${huespedes === 1 ? 'huésped' : 'huéspedes'}. ` +
            `Quedan ${datos.habitaciones_libres} habitaciones disponibles.`);

        // Una opción por combinación de tipo + capacidad + precio,
        // para no listar quince habitaciones idénticas.
        const grupos = new Map();
        libres.forEach(h => {
            const clave = `${h.tipo}|${h.capacidad}|${h.precio}`;
            if (!grupos.has(clave)) grupos.set(clave, { ...h, cantidad: 0 });
            grupos.get(clave).cantidad++;
        });

        const opciones = Array.from(grupos.values()).sort((a, b) => a.precio - b.precio);
        const recomendada = datos.recomendacion && datos.recomendacion.habitacion_recomendada;

        const cont = $('#opciones-habitacion');
        cont.innerHTML = '';
        opciones.forEach((op, i) => {
            const esRecomendada = recomendada &&
                op.tipo === recomendada.tipo &&
                op.capacidad === recomendada.capacidad &&
                op.precio === recomendada.precio;
            const marcar = esRecomendada || (i === 0 && !recomendada);

            const label = document.createElement('label');
            label.className = 'opcion';
            label.innerHTML =
                `<input type="radio" name="habitacion" value="${i}">
                 <span class="opcion-datos">
                   <strong></strong>
                   <span class="detalle"></span>
                 </span>
                 <span class="opcion-precio">
                   <span class="monto"></span>
                   <small></small>
                 </span>`;

            $('strong', label).textContent =
                `${op.tipo} · hasta ${op.capacidad} ${op.capacidad === 1 ? 'persona' : 'personas'}`;
            $('.detalle', label).textContent =
                (esRecomendada ? 'Recomendada para tu grupo · ' : '') +
                `${op.cantidad} disponible${op.cantidad === 1 ? '' : 's'}`;
            const totalOpcion = op.precio_total != null ? op.precio_total : op.precio * n;
            $('.monto', label).textContent = pesos(totalOpcion);
            $('small', label).textContent =
                `${pesos(op.precio)} × ${n} ${n === 1 ? 'noche' : 'noches'}` +
                (op.descuento_transferencia
                    ? ` · ${pesos(op.precio_total_transferencia)} por transferencia`
                    : '');

            const radio = $('input', label);
            radio.checked = marcar;
            radio.addEventListener('change', () => {
                estado.habitacionElegida = op;
                actualizarResumen();
            });
            if (marcar) estado.habitacionElegida = op;

            cont.appendChild(label);
        });

        actualizarResumen();
    }

    function mostrarSinLugar(entrada, salida, huespedes) {
        mostrarAviso('error', 'No hay habitaciones para esas fechas',
            `Para ${huespedes} ${huespedes === 1 ? 'huésped' : 'huéspedes'} del ${fechaLarga(entrada)} al ${fechaLarga(salida)}.`);

        $('#opciones-habitacion').innerHTML =
            `<div class="aviso visible" data-tipo="cargando">
               <i class="fa-solid fa-lightbulb aviso-icono" aria-hidden="true"></i>
               <div>
                 <h3>Probá con esto</h3>
                 <p>Corré las fechas uno o dos días, o reducí la cantidad de huéspedes.
                    Si necesitás justo esas fechas, escribinos: a veces se libera algo que todavía no está cargado.</p>
               </div>
             </div>
             <a class="boton boton-whatsapp" href="${enlaceWhatsApp(
                `Hola! Busqué en la web del ${entrada} al ${salida} para ${huespedes} huésped(es) y no había disponibilidad. ¿Tienen alguna alternativa?`
              )}" target="_blank" rel="noopener">
               <i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Consultar alternativas por WhatsApp
             </a>`;

        $('#resumen').classList.remove('visible');
        estado.habitacionElegida = null;
    }

    /* ---------- Resumen ---------- */
    function calcularTotales() {
        const hab = estado.habitacionElegida;
        if (!hab) return null;
        const entrada = $('#checkin').value;
        const salida = $('#checkout').value;
        if (!entrada || !salida) return null;

        const n = noches(entrada, salida);
        const mascota = $('#mascota').checked;

        // El total lo manda ya sumado el sistema: cada noche puede valer
        // distinto según cuánto hotel esté ocupado esa noche, así que
        // multiplicar el promedio por las noches da otro número.
        const base = hab.precio_total != null ? hab.precio_total : hab.precio * n;

        const porNoche = hab.extra_mascota_por_noche != null
            ? hab.extra_mascota_por_noche
            : COSTO_MASCOTA_POR_DEFECTO;
        const extraMascota = mascota ? porNoche * n : 0;

        const descuentoPorNoche = hab.descuento_transferencia || 0;
        const descuento = descuentoPorNoche * n;

        // El total es el de lista. El descuento se gana pagando TODA la
        // estadía por transferencia, y eso no se sabe al reservar: el huésped
        // seña por transferencia y después puede llegar al hotel y pagar el
        // saldo en efectivo o con tarjeta. Mostrar los dos y que elija.
        const total = base + extraMascota;
        const totalConTransferencia = Math.max(0, total - descuento);
        const sena = Math.round(total * 0.5);

        return {
            n, mascota, base, extraMascota,
            porNoche, descuentoPorNoche, descuento,
            total, totalConTransferencia,
            sena,
            saldo: Math.max(0, total - sena),
            saldoConTransferencia: Math.max(0, totalConTransferencia - sena),
            entrada, salida, hab
        };
    }

    function actualizarResumen() {
        const t = calcularTotales();
        const resumen = $('#resumen');
        if (!t) { resumen.classList.remove('visible'); return; }

        const filas = [
            ['Habitación', `${t.hab.tipo} · hasta ${t.hab.capacidad} personas`],
            ['Entrada', `${fechaLarga(t.entrada)}, desde las 12:00`],
            ['Salida', `${fechaLarga(t.salida)}, hasta las 10:00`],
            ['Noches', String(t.n)],
            [`${pesos(t.hab.precio)} × ${t.n} ${t.n === 1 ? 'noche' : 'noches'}`, pesos(t.base)]
        ];
        if (t.mascota) {
            filas.push([
                `Mascota · ${pesos(t.porNoche)} × ${t.n} ${t.n === 1 ? 'noche' : 'noches'}`,
                pesos(t.extraMascota)
            ]);
        }

        $('#resumen-lista').innerHTML =
            filas.map(() => '<div class="resumen-fila"><dt></dt><dd></dd></div>').join('') +
            '<div class="resumen-total"><dt>Total de la estadía</dt><dd></dd></div>';

        $$('#resumen-lista .resumen-fila').forEach((fila, i) => {
            $('dt', fila).textContent = filas[i][0];
            $('dd', fila).textContent = filas[i][1];
        });
        $('#resumen-lista .resumen-total dd').textContent = pesos(t.total);

        // El descuento es por transferencia, por noche, y alcanza con señar.
        // Antes decía "efectivo o transferencia" y "pagando el total": las dos
        // cosas eran distintas de lo que hace el sistema.
        let aviso = `Para confirmar se abona una seña de <strong class="sena"></strong> (50 %) por transferencia.`;
        if (t.descuento > 0) {
            aviso += ` Después, el saldo de <strong class="saldo"></strong> ` +
                     `queda en <strong class="saldo-dto"></strong> si también lo transferís: ` +
                     `son <strong class="dto"></strong> de descuento por pagar toda la estadía por transferencia.`;
        }
        $('#resumen-sena').innerHTML = aviso;
        $('#resumen-sena .sena').textContent = pesos(t.sena);
        if (t.descuento > 0) {
            $('#resumen-sena .saldo').textContent = pesos(t.saldo);
            $('#resumen-sena .saldo-dto').textContent = pesos(t.saldoConTransferencia);
            $('#resumen-sena .dto').textContent = pesos(t.descuento);
        }

        resumen.classList.add('visible');
    }

    /* ---------- Datos del huésped ---------- */
    function validarDatos() {
        limpiarErrores($('.panel-paso[data-paso="3"]'));
        let ok = true;

        const requeridos = {
            firstName: 'Escribí tu nombre.',
            lastName: 'Escribí tu apellido.',
            email: 'Necesitamos un email para mandarte la confirmación.',
            phone: 'Dejanos un teléfono por si necesitamos avisarte algo.'
        };

        Object.entries(requeridos).forEach(([id, mensaje]) => {
            if (!$('#' + id).value.trim()) { marcarError(id, mensaje); ok = false; }
        });

        const email = $('#email').value.trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            marcarError('email', 'Revisá el email: parece que le falta algo.');
            ok = false;
        }

        const tel = $('#phone').value.replace(/\D/g, '');
        if (tel && tel.length < 8) {
            marcarError('phone', 'El teléfono parece incompleto.');
            ok = false;
        }
        return ok;
    }

    async function enviarReserva(evento) {
        evento.preventDefault();
        if (!validarDatos()) {
            toast('Revisá los campos marcados en rojo.', 'error');
            return;
        }

        const t = calcularTotales();
        if (!t) {
            toast('Volvé al paso 1 y consultá la disponibilidad.', 'error');
            irAPaso(1);
            return;
        }

        const boton = $('#boton-confirmar');
        const textoOriginal = boton.innerHTML;
        boton.disabled = true;
        boton.innerHTML = '<i class="fa-solid fa-spinner girando" aria-hidden="true"></i> Confirmando…';

        const datos = {
            firstName: $('#firstName').value.trim(),
            lastName: $('#lastName').value.trim(),
            email: $('#email').value.trim(),
            phone: $('#phone').value.trim(),
            checkin: t.entrada,
            checkout: t.salida,
            roomType: t.hab.tipo,
            guests: Number($('#guests').value),
            requests: $('#requests').value.trim() || null,
            pet: t.mascota,
            tipoPago: 'transferencia',
            'montoSeña': t.sena
        };

        try {
            const r = await fetch(`${BACKEND}/reservas-web`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(datos)
            });
            if (!r.ok) throw new Error(`El servidor respondió ${r.status}`);

            const respuesta = await r.json();
            if (respuesta.success === false) throw new Error(respuesta.error || 'Error del sistema');

            abrirModalConfirmacion(respuesta.confirmacion || `CS${Date.now().toString().slice(-8)}`, t);
            $('#form-reserva').reset();
            estado.disponibilidad = null;
            estado.habitacionElegida = null;
            $('#resumen').classList.remove('visible');
            $('#opciones-habitacion').innerHTML = '';
            ocultarAviso();
            irAPaso(1);
        } catch (e) {
            console.error('Error al enviar la reserva:', e);
            mostrarAviso('error', 'No pudimos registrar la reserva',
                'Tus datos no se perdieron. Probá de nuevo en un momento, o mandanos los datos por WhatsApp y la cargamos nosotros.');
            $('.panel-paso[data-paso="3"] .acciones-paso').scrollIntoView({ block: 'center', behavior: 'smooth' });
            toast('No se pudo confirmar la reserva. Mirá el mensaje de arriba.', 'error');
        } finally {
            boton.disabled = false;
            boton.innerHTML = textoOriginal;
        }
    }

    /* ---------- Modal de confirmación ---------- */
    let ultimaReserva = null;

    function abrirModalConfirmacion(codigo, totales) {
        ultimaReserva = { codigo, totales };
        $('#numero-confirmacion').textContent = codigo;
        $('#monto-sena').textContent = pesos(totales.sena);
        $('#modal-confirmacion').classList.add('abierto');
        document.body.style.overflow = 'hidden';
        $('#modal-cerrar').focus();
    }

    function cerrarModal() {
        $('#modal-confirmacion').classList.remove('abierto');
        document.body.style.overflow = '';
    }

    async function copiarAlias() {
        try {
            await navigator.clipboard.writeText('santinocasitas');
            toast('Alias copiado: santinocasitas');
        } catch (e) {
            toast('No se pudo copiar. El alias es: santinocasitas', 'error');
        }
    }

    /* ---------- WhatsApp ---------- */
    function enlaceWhatsApp(texto) {
        return `https://wa.me/${TELEFONO}?text=${encodeURIComponent(texto)}`;
    }

    function abrirWhatsApp(texto) {
        window.open(enlaceWhatsApp(texto), '_blank', 'noopener');
    }

    function whatsAppComprobante() {
        if (!ultimaReserva) return;
        const { codigo, totales } = ultimaReserva;
        abrirWhatsApp(
`Hola! Adjunto el comprobante de la seña.

Confirmación: ${codigo}
Entrada: ${fechaLarga(totales.entrada)}
Salida: ${fechaLarga(totales.salida)}
Seña transferida: ${pesos(totales.sena)}`
        );
    }

    /* ============================================================
       GALERÍA — visor de imagen
       ============================================================ */
    let focoPrevio = null;

    function abrirVisor(boton) {
        const img = $('img', boton);
        const visor = $('#visor');
        $('#visor-img').src = img.src;
        $('#visor-img').alt = img.alt;
        $('#visor-pie').textContent = img.alt;
        visor.classList.add('abierto');
        document.body.style.overflow = 'hidden';
        focoPrevio = boton;
        $('#visor-cerrar').focus();
    }

    function cerrarVisor() {
        $('#visor').classList.remove('abierto');
        $('#visor-img').src = '';
        document.body.style.overflow = '';
        if (focoPrevio) { focoPrevio.focus(); focoPrevio = null; }
    }

    /* ============================================================
       ARRANQUE
       ============================================================ */
    document.addEventListener('DOMContentLoaded', function () {

        /* --- Navegación --- */
        $$('[data-seccion]').forEach(el => {
            el.addEventListener('click', ev => {
                ev.preventDefault();
                mostrarSeccion(el.dataset.seccion);
            });
        });

        $('#boton-menu').addEventListener('click', alternarMenu);

        window.addEventListener('popstate', () => {
            mostrarSeccion(location.hash.slice(1) || 'inicio', false);
        });

        window.addEventListener('scroll', () => {
            $('#barra-nav').classList.toggle('desplazada', window.scrollY > 20);
        }, { passive: true });

        document.addEventListener('keydown', ev => {
            if (ev.key !== 'Escape') return;
            if ($('#visor').classList.contains('abierto')) return cerrarVisor();
            if ($('#modal-confirmacion').classList.contains('abierto')) return cerrarModal();
            cerrarMenu();
        });

        /* --- Fechas mínimas --- */
        const hoy = isoDesdeHoy(0);
        $('#checkin').min = hoy;
        $('#checkout').min = isoDesdeHoy(1);

        $('#checkin').addEventListener('change', function () {
            if (!this.value) return;
            const siguiente = new Date(aFecha(this.value));
            siguiente.setDate(siguiente.getDate() + 1);
            const minSalida = siguiente.toISOString().slice(0, 10);
            $('#checkout').min = minSalida;
            if (!$('#checkout').value || $('#checkout').value <= this.value) {
                $('#checkout').value = minSalida;
            }
        });

        /* --- Asistente --- */
        $('#boton-verificar').addEventListener('click', verificarDisponibilidad);
        $('#boton-volver-1').addEventListener('click', () => irAPaso(1));
        $('#boton-volver-2').addEventListener('click', () => irAPaso(2));
        $('#boton-continuar').addEventListener('click', () => {
            if (!estado.habitacionElegida) {
                toast('Elegí una habitación para continuar.', 'error');
                return;
            }
            irAPaso(3);
        });
        $('#mascota').addEventListener('change', actualizarResumen);
        $('#form-reserva').addEventListener('submit', enviarReserva);

        // Si cambian fechas o huéspedes, la disponibilidad anterior ya no vale
        ['checkin', 'checkout', 'guests'].forEach(id => {
            $('#' + id).addEventListener('change', () => {
                if (estado.disponibilidad) {
                    estado.disponibilidad = null;
                    estado.habitacionElegida = null;
                    $('#opciones-habitacion').innerHTML = '';
                    $('#resumen').classList.remove('visible');
                    ocultarAviso();
                }
            });
        });

        /* --- Modal --- */
        $('#modal-cerrar').addEventListener('click', cerrarModal);
        $('#modal-confirmacion').addEventListener('click', ev => {
            if (ev.target.id === 'modal-confirmacion') cerrarModal();
        });
        $('#boton-copiar-alias').addEventListener('click', copiarAlias);
        $('#boton-comprobante').addEventListener('click', whatsAppComprobante);

        /* --- Galería --- */
        $$('.galeria-item').forEach(b => b.addEventListener('click', () => abrirVisor(b)));
        $('#visor-cerrar').addEventListener('click', cerrarVisor);
        $('#visor').addEventListener('click', ev => {
            if (ev.target.id === 'visor') cerrarVisor();
        });

        /* --- WhatsApp general --- */
        $$('[data-whatsapp]').forEach(el => {
            el.addEventListener('click', ev => {
                ev.preventDefault();
                abrirWhatsApp(el.dataset.whatsapp ||
                    'Hola! Me gustaría consultar por disponibilidad y tarifas en Complejo Santino.');
            });
        });

        /* --- Formulario de contacto ---
           No hay endpoint de consultas en el backend, así que el mensaje se
           entrega por WhatsApp en lugar de descartarse en silencio. */
        $('#form-contacto').addEventListener('submit', function (ev) {
            ev.preventDefault();
            const nombre = $('#contactName').value.trim();
            const email = $('#contactEmail').value.trim();
            const asunto = $('#subject').value.trim();
            const mensaje = $('#message').value.trim();

            if (!nombre || !email || !mensaje) {
                toast('Completá tu nombre, tu email y el mensaje.', 'error');
                return;
            }

            abrirWhatsApp(
`Hola! Les escribo desde la web de Complejo Santino.

Asunto: ${asunto || 'Consulta general'}

${mensaje}

—
${nombre}
${email}`
            );
            this.reset();
            toast('Se abrió WhatsApp con tu consulta lista para enviar.');
        });

        /* --- Sección inicial según la URL --- */
        mostrarSeccion(location.hash.slice(1) || 'inicio', false);
    });
})();
