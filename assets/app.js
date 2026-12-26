/* ============================================================
   COMPLEJO SANTINO — comportamiento del sitio
   (sin "?." ni "catch {}" para que funcione en celulares viejos)
   ============================================================ */
(function () {
    'use strict';

    const BACKEND = 'https://hotel-santino-backend-production.up.railway.app';
    const TELEFONO = '5493756444420';
    // El cargo por mascota y el descuento por transferencia los decide el
    // sistema de gestión y vienen en la respuesta de disponibilidad.
    // Este valor es solo el respaldo si la respuesta no trae el campo.
    const COSTO_MASCOTA_POR_DEFECTO = 10000;

    /* Aviso de pocas habitaciones en los resultados:
       'siempre'               se muestra en toda búsqueda con lugar (pedido del hotel)
       'solo-si-quedan-pocas'  solo cuando quedan UMBRAL_POCAS o menos */
    const AVISO_POCAS = 'siempre';
    const UMBRAL_POCAS = 3;

    const TITULO_BASE = 'Complejo Santino — Hotel & Restobar, Ruta 14 km 683';
    const DESTINOS = ['inicio', 'habitaciones', 'servicios', 'galeria', 'contacto', 'reservas'];
    const MAX_HUESPEDES = 7;

    const TIPOS = {
        'estándar': { foto: 'images/res-estandar.jpg', texto: 'Aire acondicionado, Smart TV, Starlink y baño privado.' },
        'confort':  { foto: 'images/res-confort.jpg',  texto: 'Todo lo de Estándar, más frigobar, pava eléctrica y secador.' }
    };

    const estado = { paso: 1, opciones: [], elegida: null, buscando: false };

    const root = document.documentElement;
    const $  = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

    /* ---------- Dinero ----------
       Nunca escribir "$" pegado a una interpolación: desaparece. Pasar por acá. */
    const FORMATO = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
    const pesos = (n) => FORMATO.format(Number(n) || 0);

    /* ---------- Fechas (siempre en hora local, no UTC) ---------- */
    const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const dos = (n) => String(n).padStart(2, '0');
    const aISO = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
    function aFecha(iso) {
        const p = String(iso).split('-').map(Number);
        return new Date(p[0], p[1] - 1, p[2]);
    }
    function sumarDias(iso, n) {
        const d = aFecha(iso);
        d.setDate(d.getDate() + n);
        return aISO(d);
    }
    const hoy = () => aISO(new Date());
    const noches = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 86400000);
    function fechaCorta(iso) {
        const f = aFecha(iso);
        // El año solo hace falta si la fecha está a casi un año o más
        const anio = f - new Date() > 330 * 86400000 ? ` ${f.getFullYear()}` : '';
        return `${DIAS[f.getDay()]} ${f.getDate()} ${MESES[f.getMonth()]}${anio}`;
    }
    const fechaLarga = (iso) => aFecha(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
    const plural = (n, uno, muchos) => `${n} ${n === 1 ? uno : muchos}`;

    /* ---------- Utilidades de DOM ---------- */
    function crear(tag, clase, texto) {
        const el = document.createElement(tag);
        if (clase) el.className = clase;
        if (texto !== undefined) el.textContent = texto;
        return el;
    }
    function icono(clase) {
        const i = crear('i', clase);
        i.setAttribute('aria-hidden', 'true');
        return i;
    }
    function toast(mensaje, tipo) {
        const t = crear('div', 'toast', mensaje);
        t.dataset.tipo = tipo || 'ok';
        t.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
        $('#toasts').appendChild(t);
        setTimeout(() => t.remove(), 4500);
    }
    const enlaceWhatsApp = (texto) => `https://wa.me/${TELEFONO}?text=${encodeURIComponent(texto)}`;
    const abrirWhatsApp = (texto) => window.open(enlaceWhatsApp(texto), '_blank', 'noopener');

    /* ============================================================
       NAVEGACIÓN
       ============================================================ */
    function irA(destino, opciones) {
        const op = opciones || {};
        if (DESTINOS.indexOf(destino) === -1) destino = 'inicio';
        const vista = destino === 'reservas' ? 'reservas' : 'inicio';
        const cambiaVista = root.getAttribute('data-vista') !== vista;

        cerrarMenu();
        root.setAttribute('data-vista', vista);
        document.title = vista === 'reservas' ? `Reservar — ${TITULO_BASE}` : TITULO_BASE;
        if (op.historial !== false && location.hash !== '#' + destino) {
            history.pushState(null, '', '#' + destino);
        }

        const comportamiento = cambiaVista || op.instantaneo ? 'instant' : 'smooth';
        if (vista === 'reservas') {
            window.scrollTo({ top: 0, behavior: 'instant' });
            $('#reservas-titulo').focus({ preventScroll: true });
        } else if (destino === 'inicio') {
            window.scrollTo({ top: 0, behavior: comportamiento });
        } else {
            $('#' + destino).scrollIntoView({ behavior: comportamiento, block: 'start' });
        }
        actualizarBarra();
    }

    function actualizarBarra() {
        const solida = root.getAttribute('data-vista') === 'reservas' || window.scrollY > 24;
        $('#barra').classList.toggle('solida', solida);
    }

    function menuAbierto() { return $('#menu').classList.contains('abierto'); }
    function ponerMenu(abierto) {
        $('#menu').classList.toggle('abierto', abierto);
        $('#barra').classList.toggle('abierta', abierto);
        const b = $('#boton-menu');
        b.setAttribute('aria-expanded', String(abierto));
        b.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
        document.body.style.overflow = abierto ? 'hidden' : '';
    }
    function cerrarMenu() { if (menuAbierto()) ponerMenu(false); }

    /* ============================================================
       FECHAS Y HUÉSPEDES
       ============================================================ */
    function pintarFecha(input) {
        const span = $(`.fecha-valor[data-para="${input.id}"]`);
        span.textContent = input.value ? fechaCorta(input.value) : 'Elegí fecha';
        span.dataset.vacio = input.value ? 'no' : 'si';
        if (input.value) input.closest('.fecha').classList.remove('con-error');
    }

    function ponerFecha(input, valor) {
        input.value = valor;
        pintarFecha(input);
    }

    function enlazarFechas(idEntrada, idSalida) {
        const entrada = $('#' + idEntrada);
        const salida = $('#' + idSalida);
        entrada.min = hoy();
        salida.min = sumarDias(hoy(), 1);

        function alCambiarEntrada() {
            if (entrada.value) {
                const minima = sumarDias(entrada.value, 1);
                salida.min = minima;
                if (!salida.value || salida.value <= entrada.value) ponerFecha(salida, minima);
            }
            pintarFecha(entrada);
        }
        entrada.addEventListener('input', alCambiarEntrada);
        entrada.addEventListener('change', alCambiarEntrada);
        salida.addEventListener('input', () => pintarFecha(salida));
        salida.addEventListener('change', () => pintarFecha(salida));

        [entrada, salida].forEach(input => {
            pintarFecha(input);
            // En escritorio, tocar cualquier parte de la tarjeta abre el calendario
            input.addEventListener('click', () => {
                try { if (input.showPicker) input.showPicker(); } catch (e) { /* ya estaba abierto */ }
            });
        });
    }

    function ponerHuespedes(id, n) {
        const valor = Math.min(MAX_HUESPEDES, Math.max(1, n));
        const caja = $(`.contador[data-para="${id}"]`);
        $('#' + id).value = valor;
        $('output', caja).textContent = valor;
        $('[data-delta="-1"]', caja).disabled = valor <= 1;
        $('[data-delta="1"]', caja).disabled = valor >= MAX_HUESPEDES;
    }

    function enlazarContadores() {
        $$('.contador').forEach(caja => {
            const id = caja.dataset.para;
            $$('button', caja).forEach(b => b.addEventListener('click', () => {
                ponerHuespedes(id, Number($('#' + id).value) + Number(b.dataset.delta));
                if (id === 'guests') invalidarBusqueda();
            }));
            ponerHuespedes(id, Number($('#' + id).value));
        });
    }

    /* ============================================================
       PRECIOS "DESDE" EN LA PORTADA — salen del sistema del hotel
       ============================================================ */
    async function pedirDisponibilidad(entrada, salida, huespedes) {
        const params = new URLSearchParams({ checkin: entrada, checkout: salida, huespedes: huespedes });
        const r = await fetch(`${BACKEND}/verificar-disponibilidad?${params}`, { headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
    }

    const costoMascota = (hab) => (hab && hab.extra_mascota_por_noche != null)
        ? hab.extra_mascota_por_noche : COSTO_MASCOTA_POR_DEFECTO;

    function pintarCostoMascota(monto) {
        if (monto == null) return;
        $$('[data-costo-mascota]').forEach(el => (el.textContent = pesos(monto)));
    }

    async function cargarPrecios() {
        // Dos fechas distintas: si mañana está llena la habitación más barata, el "desde" no se infla
        const consultas = [1, 21].map(n => pedirDisponibilidad(sumarDias(hoy(), n), sumarDias(hoy(), n + 1), 1)
            .catch(() => null));
        const respuestas = await Promise.all(consultas);
        const primera = respuestas.reduce((a, d) => a || ((d && d.habitaciones_disponibles) || [])[0], null);
        if (primera) pintarCostoMascota(primera.extra_mascota_por_noche);
        const minimos = {};
        respuestas.forEach(datos => {
            ((datos && datos.habitaciones_disponibles) || []).forEach(h => {
                const t = String(h.tipo || '').toLowerCase();
                if (h.precio > 0 && (!minimos[t] || h.precio < minimos[t])) minimos[t] = h.precio;
            });
        });
        $$('[data-precio-tipo]').forEach(el => {
            const monto = minimos[el.dataset.precioTipo.toLowerCase()];
            $('.precio-desde', el).textContent = monto ? 'Por noche, desde' : '\u00a0';
            $('.precio-monto', el).textContent = monto ? pesos(monto) : 'Consultar tarifa';
        });
    }

    /* ============================================================
       RESERVA
       ============================================================ */
    const ETIQUETAS = {
        1: ['Ver disponibilidad', 'fa-arrow-right'],
        2: ['Continuar', 'fa-arrow-right'],
        3: ['Confirmar reserva', 'fa-check']
    };

    function pintarBoton(texto, icon) {
        const b = $('#boton-principal');
        b.textContent = texto + ' ';
        b.appendChild(icono('fa-solid ' + icon));
    }

    function irAPaso(n, sinMover) {
        estado.paso = n;
        $$('.panel').forEach(p => p.classList.toggle('activo', Number(p.dataset.paso) === n));
        $$('.paso').forEach(p => {
            const num = Number(p.dataset.paso);
            if (num === n) p.setAttribute('aria-current', 'step');
            else p.removeAttribute('aria-current');
            p.dataset.completo = num < n ? 'si' : 'no';
        });
        $('#boton-atras').hidden = n === 1;
        $('#fila-mascota').hidden = n === 2 && !estado.elegida;
        const sinOpciones = n === 2 && !estado.elegida;
        $('.acciones').hidden = sinOpciones;
        pintarBoton(ETIQUETAS[n][0], ETIQUETAS[n][1]);
        actualizarResumen();
        if (!sinMover) {
            const tope = $('.pasos').getBoundingClientRect().top + window.scrollY - 90;
            if (window.scrollY > tope) window.scrollTo({ top: tope, behavior: 'smooth' });
        }
    }

    function invalidarBusqueda() {
        estado.opciones = [];
        estado.elegida = null;
        $('#resultado').textContent = '';
        if (estado.paso !== 1) irAPaso(1, true);
        else actualizarResumen();
    }

    function validarFechas() {
        const entrada = $('#checkin');
        const salida = $('#checkout');
        let mensaje = '';
        if (!entrada.value || !salida.value) mensaje = 'Elegí la fecha de llegada y la de salida.';
        else if (entrada.value < hoy()) mensaje = 'La fecha de llegada ya pasó.';
        else if (noches(entrada.value, salida.value) < 1) mensaje = 'La salida tiene que ser al menos un día después.';

        entrada.closest('.fecha').classList.toggle('con-error', !!mensaje && (!entrada.value || entrada.value < hoy()));
        salida.closest('.fecha').classList.toggle('con-error', !!mensaje && !!entrada.value);
        $('#error-fechas').textContent = mensaje;
        return !mensaje;
    }

    /* ---------- Resultados ---------- */
    function datosBusqueda() {
        return { entrada: $('#checkin').value, salida: $('#checkout').value, huespedes: Number($('#guests').value) };
    }

    function cabeceraResultados(b) {
        const n = noches(b.entrada, b.salida);
        const cab = crear('div', 'res-cabecera');
        cab.appendChild(crear('p', '', `${fechaCorta(b.entrada)} al ${fechaCorta(b.salida)} · ${plural(n, 'noche', 'noches')} · ${plural(b.huespedes, 'huésped', 'huéspedes')}`));
        const cambiar = crear('button', '', 'Cambiar');
        cambiar.type = 'button';
        cambiar.addEventListener('click', () => irAPaso(1));
        cab.appendChild(cambiar);
        return cab;
    }

    function pantallaCargando() {
        const caja = crear('div', 'cargando');
        caja.appendChild(crear('p', '', 'Consultando disponibilidad…'));
        caja.appendChild(crear('div', 'hueso'));
        caja.appendChild(crear('div', 'hueso'));
        $('#resultado').replaceChildren(caja);
    }

    function pantallaEstado(tipo, titulo, texto, mensajeWsp) {
        const caja = crear('div', 'estado' + (tipo === 'error' ? ' estado-error' : ''));
        caja.appendChild(icono('fa-solid ' + (tipo === 'error' ? 'fa-triangle-exclamation' : 'fa-calendar-xmark')));
        caja.appendChild(crear('h3', '', titulo));
        caja.appendChild(crear('p', '', texto));
        const botones = crear('div', 'estado-botones');
        const otra = crear('button', 'boton boton-linea', 'Cambiar fechas');
        otra.type = 'button';
        otra.addEventListener('click', () => irAPaso(1));
        const wsp = crear('a', 'boton boton-whatsapp', ' Consultar por WhatsApp');
        wsp.prepend(icono('fa-brands fa-whatsapp'));
        wsp.href = enlaceWhatsApp(mensajeWsp);
        wsp.target = '_blank';
        wsp.rel = 'noopener';
        botones.append(otra, wsp);
        caja.appendChild(botones);
        $('#resultado').replaceChildren(caja);
    }

    function filaTarifa(op, indice, n) {
        const fila = crear('label', 'tarifa');
        const radio = crear('input');
        radio.type = 'radio';
        radio.name = 'habitacion';
        radio.checked = op === estado.elegida;
        radio.addEventListener('change', () => { estado.elegida = op; pintarCostoMascota(costoMascota(op)); actualizarResumen(); });

        const datos = crear('span', 'tarifa-datos');
        datos.appendChild(crear('strong', '', `Hasta ${plural(op.capacidad, 'persona', 'personas')}`));
        if (op.ideal) datos.appendChild(crear('span', 'ideal', 'Ideal para tu grupo'));

        const precio = crear('span', 'tarifa-precio');
        // Cada noche puede valer distinto: el total lo manda sumado el sistema
        const total = op.precio_total != null ? op.precio_total : op.precio * n;
        precio.appendChild(crear('strong', '', pesos(total)));
        const varia = new Set((op.noches_detalle || []).map(d => d.precio)).size > 1;
        precio.appendChild(crear('small', '', n === 1 ? 'por noche' : `${pesos(op.precio)} por noche${varia ? ' en promedio' : ''}`));
        if (op.descuento_transferencia) {
            precio.appendChild(crear('small', 'transf', `${pesos(op.precio_total_transferencia)} por transferencia`));
        }

        fila.append(radio, datos, precio);
        return fila;
    }

    function mostrarOpciones(datos, b) {
        const n = noches(b.entrada, b.salida);
        const rec = datos.recomendacion && datos.recomendacion.habitacion_recomendada;

        // Una fila por tipo + capacidad + precio (no quince habitaciones iguales)
        const unicas = new Map();
        datos.habitaciones_disponibles.forEach(h => {
            const clave = `${h.tipo}|${h.capacidad}|${h.precio}`;
            if (!unicas.has(clave)) {
                const ideal = !!rec && h.tipo === rec.tipo && h.capacidad === rec.capacidad && h.precio === rec.precio;
                unicas.set(clave, Object.assign({}, h, { ideal: ideal }));
            }
        });
        estado.opciones = Array.from(unicas.values()).sort((x, y) => x.precio - y.precio);
        estado.elegida = estado.opciones.find(o => o.ideal) || estado.opciones[0];
        pintarCostoMascota(costoMascota(estado.elegida));

        const trozos = [cabeceraResultados(b)];

        const quedanPocas = AVISO_POCAS === 'siempre' || datos.habitaciones_libres <= UMBRAL_POCAS;
        if (quedanPocas) {
            const aviso = crear('p', 'escasez', 'Quedan pocas habitaciones para esta fecha');
            aviso.prepend(icono('fa-solid fa-hourglass-half'));
            trozos.push(aviso);
        }

        const tipos = Array.from(new Set(estado.opciones.map(o => o.tipo)));
        tipos.sort((x, y) => (y === estado.elegida.tipo) - (x === estado.elegida.tipo));

        tipos.forEach(tipo => {
            const info = TIPOS[String(tipo).toLowerCase()] || TIPOS['estándar'];
            const tarjeta = crear('section', 'tipo');
            const cab = crear('div', 'tipo-cabecera');
            const img = crear('img');
            img.src = info.foto;
            img.alt = `Habitación ${tipo}`;
            img.width = 720;
            img.height = 405;
            const texto = crear('div', 'tipo-texto');
            texto.append(crear('h3', '', tipo), crear('p', '', info.texto));
            cab.append(img, texto);
            tarjeta.appendChild(cab);

            const delTipo = estado.opciones.filter(o => o.tipo === tipo);
            const visibles = delTipo.filter((o, i) => i < 3 || o === estado.elegida);
            const resto = delTipo.filter(o => visibles.indexOf(o) === -1);
            visibles.forEach((o, i) => tarjeta.appendChild(filaTarifa(o, i, n)));
            if (resto.length) {
                const mas = crear('details', 'mas');
                const s = crear('summary', '', `Ver ${plural(resto.length, 'opción más grande', 'opciones más grandes')} `);
                s.appendChild(icono('fa-solid fa-chevron-down'));
                mas.appendChild(s);
                resto.forEach((o, i) => mas.appendChild(filaTarifa(o, i, n)));
                tarjeta.appendChild(mas);
            }
            trozos.push(tarjeta);
        });

        $('#resultado').replaceChildren(...trozos);
    }

    async function verificar() {
        if (estado.buscando || !validarFechas()) return;
        const b = datosBusqueda();
        const boton = $('#boton-principal');

        estado.buscando = true;
        estado.elegida = null;
        estado.opciones = [];
        pantallaCargando();
        irAPaso(2);
        boton.disabled = true;

        try {
            const datos = await pedirDisponibilidad(b.entrada, b.salida, b.huespedes);
            if (datos.disponible && (datos.habitaciones_disponibles || []).length) {
                mostrarOpciones(datos, b);
            } else {
                pantallaEstado('sin-lugar', 'No hay lugar para esas fechas',
                    `Del ${fechaLarga(b.entrada)} al ${fechaLarga(b.salida)} para ${plural(b.huespedes, 'huésped', 'huéspedes')}. Probá correr las fechas o escribinos: a veces se libera algo.`,
                    `Hola! Busqué en la web del ${b.entrada} al ${b.salida} para ${b.huespedes} huésped(es) y no había disponibilidad. ¿Tienen alguna alternativa?`);
            }
        } catch (e) {
            console.error('Error al consultar disponibilidad:', e);
            pantallaEstado('error', 'No pudimos consultar',
                'Puede ser la conexión. Probá de nuevo en un momento o escribinos y lo vemos al instante.',
                `Hola! Quise reservar por la web del ${b.entrada} al ${b.salida} para ${b.huespedes} huésped(es) y no cargó la disponibilidad. ¿Me ayudan?`);
        } finally {
            estado.buscando = false;
            boton.disabled = false;
            irAPaso(2, true);
        }
    }

    /* ---------- Resumen ---------- */
    function calcular() {
        const h = estado.elegida;
        const b = datosBusqueda();
        if (!h || !b.entrada || !b.salida) return null;
        const n = noches(b.entrada, b.salida);
        const mascota = $('#mascota').checked;
        const base = h.precio_total != null ? h.precio_total : h.precio * n;
        const porNoche = costoMascota(h);
        const extra = mascota ? porNoche * n : 0;
        // El total es el de lista. El descuento se gana pagando TODA la estadía
        // por transferencia, y eso no se sabe al reservar: se muestran los dos.
        const total = base + extra;
        const descuento = (h.descuento_transferencia || 0) * n;
        const sena = Math.round(total * 0.5);
        return { h: h, n: n, mascota: mascota, porNoche: porNoche, base: base, extra: extra, total: total,
                 descuento: descuento, sena: sena,
                 saldo: Math.max(0, total - sena),
                 saldoConTransferencia: Math.max(0, total - descuento - sena),
                 entrada: b.entrada, salida: b.salida, huespedes: b.huespedes };
    }

    function linea(dt, dd) {
        const d = crear('div');
        d.append(crear('dt', '', dt), crear('dd', '', dd));
        return d;
    }

    function actualizarResumen() {
        const b = datosBusqueda();
        const t = calcular();
        $('#t-llegada').textContent = b.entrada ? fechaCorta(b.entrada) : '—';
        $('#t-salida').textContent = b.salida ? fechaCorta(b.salida) : '—';
        $('#ticket').classList.toggle('vacio', !t);
        $('#t-vacio').hidden = !!t;
        $('#t-total').hidden = !t;
        $('#t-sena').hidden = !t;
        $('#acciones-total').hidden = !t || estado.paso === 1;
        const hayDescuento = !!t && t.descuento > 0;
        $('#t-transf').hidden = !hayDescuento;
        $('#acciones-transf').hidden = !hayDescuento;
        $('#t-nota-desc').hidden = !!t;
        if (!t) { $('#t-lineas').textContent = ''; return; }

        const lineas = [
            linea('Habitación', `${t.h.tipo}, hasta ${t.h.capacidad}`),
            linea('Huéspedes', String(t.huespedes)),
            linea(`${pesos(t.h.precio)} × ${plural(t.n, 'noche', 'noches')}`, pesos(t.base))
        ];
        if (t.mascota) lineas.push(linea(`Mascota · ${pesos(t.porNoche)} × ${t.n}`, pesos(t.extra)));
        $('#t-lineas').replaceChildren(...lineas);
        $('#t-total strong').textContent = pesos(t.total);
        let aviso = `Seña para confirmar: ${pesos(t.sena)}. Saldo: ${pesos(t.saldo)}`;
        if (hayDescuento) {
            const conTransferencia = t.total - t.descuento;
            $('#t-transf strong').textContent = pesos(conTransferencia);
            $('#t-transf .ahorro').textContent = `Ahorrás ${pesos(t.descuento)}`;
            $('#acciones-transf').textContent = `${pesos(conTransferencia)} transf.`;
            aviso += `, o ${pesos(t.saldoConTransferencia)} si también lo transferís`;
        }
        aviso += '.';
        $('#t-sena').textContent = aviso;
        $('#acciones-total strong').textContent = pesos(t.total);
    }

    /* ---------- Datos del huésped y envío ---------- */
    function marcar(id, mensaje) {
        const campo = $('#' + id).closest('.campo');
        campo.classList.toggle('con-error', !!mensaje);
        $('.error', campo).textContent = mensaje || '';
    }

    function validarDatos() {
        const v = (id) => $('#' + id).value.trim();
        const errores = {
            firstName: v('firstName') ? '' : 'Escribí tu nombre.',
            lastName: v('lastName') ? '' : 'Escribí tu apellido.',
            email: !v('email') ? 'Necesitamos un email para la confirmación.'
                : (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email')) ? '' : 'Revisá el email: parece que le falta algo.'),
            phone: v('phone').replace(/\D/g, '').length >= 8 ? '' : 'Escribí un teléfono completo.'
        };
        Object.keys(errores).forEach(id => marcar(id, errores[id]));
        const primero = Object.keys(errores).find(id => errores[id]);
        if (primero) $('#' + primero).focus();
        return !primero;
    }

    let ultimaReserva = null;

    async function enviar() {
        $('#aviso-envio').textContent = '';
        if (!validarDatos()) return;
        const t = calcular();
        if (!t) { irAPaso(1); toast('Volvé a consultar la disponibilidad.', 'error'); return; }

        const boton = $('#boton-principal');
        boton.disabled = true;
        boton.textContent = 'Confirmando…';

        const cuerpo = {
            firstName: $('#firstName').value.trim(),
            lastName: $('#lastName').value.trim(),
            email: $('#email').value.trim(),
            phone: $('#phone').value.trim(),
            checkin: t.entrada,
            checkout: t.salida,
            roomType: t.h.tipo,
            guests: t.huespedes,
            requests: $('#requests').value.trim() || null,
            pet: t.mascota,
            tipoPago: 'transferencia',
            'montoSeña': t.sena
        };

        try {
            const r = await fetch(`${BACKEND}/reservas-web`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(cuerpo)
            });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const respuesta = await r.json();
            if (respuesta.success === false) throw new Error(respuesta.error || 'Error del sistema');

            abrirModal(respuesta.confirmacion || `CS${Date.now().toString().slice(-8)}`, t);
            $('#form-reserva').reset();
            ponerHuespedes('guests', 2);
            pintarFecha($('#checkin'));
            pintarFecha($('#checkout'));
            invalidarBusqueda();
        } catch (e) {
            console.error('Error al enviar la reserva:', e);
            $('#aviso-envio').textContent = 'No pudimos registrar la reserva. Tus datos siguen acá: probá de nuevo o escribinos por WhatsApp.';
            pintarBoton(ETIQUETAS[3][0], ETIQUETAS[3][1]);
        } finally {
            boton.disabled = false;
        }
    }

    function alEnviar(ev) {
        ev.preventDefault();
        if (estado.paso === 1) verificar();
        else if (estado.paso === 2) { if (estado.elegida) irAPaso(3); }
        else enviar();
    }

    /* ============================================================
       DIÁLOGOS: confirmación y visor de fotos
       ============================================================ */
    let focoPrevio = null;

    function abrirDialogo(dialogo, foco) {
        focoPrevio = document.activeElement;
        dialogo.classList.add('abierto');
        document.body.style.overflow = 'hidden';
        foco.focus();
    }
    function cerrarDialogo(dialogo) {
        dialogo.classList.remove('abierto');
        document.body.style.overflow = '';
        if (focoPrevio && document.contains(focoPrevio)) focoPrevio.focus({ preventScroll: true });
    }
    function atraparFoco(ev, dialogo) {
        const items = $$('button, a[href]', dialogo).filter(e => e.offsetParent !== null);
        const primero = items[0];
        const ultimo = items[items.length - 1];
        if (ev.shiftKey && document.activeElement === primero) { ev.preventDefault(); ultimo.focus(); }
        else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primero.focus(); }
    }

    function abrirModal(codigo, t) {
        ultimaReserva = { codigo: codigo, t: t };
        $('#numero-confirmacion').textContent = codigo;
        $('#monto-sena').textContent = pesos(t.sena);
        $('#modal-transf').hidden = !(t.descuento > 0);
        $('#modal-transf span').textContent = `Si el saldo también lo transferís, pagás ${pesos(t.saldoConTransferencia)} en vez de ${pesos(t.saldo)}.`;
        abrirDialogo($('#modal'), $('#modal-cerrar'));
    }

    async function copiarAlias() {
        try {
            await navigator.clipboard.writeText('santinocasitas');
            toast('Alias copiado: santinocasitas');
        } catch (e) {
            toast('No se pudo copiar. El alias es: santinocasitas', 'error');
        }
    }

    function enviarComprobante() {
        if (!ultimaReserva) return;
        const t = ultimaReserva.t;
        abrirWhatsApp(
`Hola! Adjunto el comprobante de la seña.

Confirmación: ${ultimaReserva.codigo}
Entrada: ${fechaLarga(t.entrada)}
Salida: ${fechaLarga(t.salida)}
Seña transferida: ${pesos(t.sena)}`);
    }

    const visor = { fotos: [], indice: 0 };
    function mostrarFoto(i) {
        visor.indice = (i + visor.fotos.length) % visor.fotos.length;
        const img = $('img', visor.fotos[visor.indice]);
        $('#visor-img').src = img.src;
        $('#visor-img').alt = img.alt;
        $('#visor-pie').textContent = `${img.alt} · ${visor.indice + 1} de ${visor.fotos.length}`;
    }
    function abrirVisor(boton) {
        // Recorre las fotos de la categoría elegida, incluidas las que no entran en la grilla
        visor.fotos = $$('#mosaico .foto').filter(f => !f.hidden);
        mostrarFoto(visor.fotos.indexOf(boton));
        abrirDialogo($('#visor'), $('#visor-cerrar'));
    }

    /* ============================================================
       ARRANQUE
       ============================================================ */
    function iniciar() {
        $('#anio').textContent = new Date().getFullYear();

        /* Navegación */
        document.addEventListener('click', ev => {
            const a = ev.target.closest('[data-ir]');
            if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
            ev.preventDefault();
            irA(a.dataset.ir);
        });
        window.addEventListener('popstate', () => {
            const h = location.hash.slice(1) || 'inicio';
            if (DESTINOS.indexOf(h) !== -1) irA(h, { historial: false });
        });
        window.addEventListener('scroll', actualizarBarra, { passive: true });
        $('#boton-menu').addEventListener('click', () => ponerMenu(!menuAbierto()));

        /* Fechas, huéspedes y buscador de la portada */
        enlazarFechas('b-checkin', 'b-checkout');
        enlazarFechas('checkin', 'checkout');
        enlazarContadores();
        ['checkin', 'checkout'].forEach(id => $('#' + id).addEventListener('change', () => {
            $('#error-fechas').textContent = '';
            invalidarBusqueda();
        }));

        $('#buscador').addEventListener('submit', ev => {
            ev.preventDefault();
            const entrada = $('#b-checkin').value;
            const salida = $('#b-checkout').value;
            ponerFecha($('#checkin'), entrada);
            ponerFecha($('#checkout'), salida);
            $('#checkout').min = sumarDias(entrada || hoy(), 1);
            ponerHuespedes('guests', Number($('#b-guests').value));
            invalidarBusqueda();
            irA('reservas');
            if (entrada && salida) verificar();
        });

        /* Reserva */
        $('#form-reserva').addEventListener('submit', alEnviar);
        $('#boton-atras').addEventListener('click', () => irAPaso(estado.paso - 1));
        $('#mascota').addEventListener('change', actualizarResumen);
        irAPaso(1, true);

        /* Confirmación */
        $('#modal-cerrar').addEventListener('click', () => cerrarDialogo($('#modal')));
        $('#modal').addEventListener('click', ev => { if (ev.target.id === 'modal') cerrarDialogo($('#modal')); });
        $('#boton-copiar').addEventListener('click', copiarAlias);
        $('#boton-comprobante').addEventListener('click', enviarComprobante);

        /* Galería */
        const mosaico = $('#mosaico');
        $$('.foto', mosaico).forEach(f => f.addEventListener('click', () => abrirVisor(f)));
        $$('.filtros button').forEach(b => b.addEventListener('click', () => {
            const filtro = b.dataset.filtro;
            $$('.filtros button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
            $$('.foto', mosaico).forEach(f => (f.hidden = filtro !== 'todas' && f.dataset.cat !== filtro));
            mosaico.classList.toggle('completo', filtro !== 'todas');
            mosaico.classList.toggle('filtrado', filtro !== 'todas');
            $('.galeria-mas').hidden = filtro !== 'todas';
        }));
        $('#ver-todas').addEventListener('click', () => {
            mosaico.classList.add('completo');
            $('.galeria-mas').hidden = true;
        });
        $('#visor-cerrar').addEventListener('click', () => cerrarDialogo($('#visor')));
        $('#visor-ant').addEventListener('click', () => mostrarFoto(visor.indice - 1));
        $('#visor-sig').addEventListener('click', () => mostrarFoto(visor.indice + 1));
        $('#visor').addEventListener('click', ev => { if (ev.target.id === 'visor') cerrarDialogo($('#visor')); });
        let inicioX = null;
        $('#visor').addEventListener('touchstart', ev => (inicioX = ev.touches[0].clientX), { passive: true });
        $('#visor').addEventListener('touchend', ev => {
            if (inicioX === null) return;
            const dx = ev.changedTouches[0].clientX - inicioX;
            if (Math.abs(dx) > 50) mostrarFoto(visor.indice + (dx < 0 ? 1 : -1));
            inicioX = null;
        });

        /* Teclado */
        document.addEventListener('keydown', ev => {
            const abierto = $('.visor.abierto') || $('.modal.abierto');
            if (ev.key === 'Escape') { if (abierto) cerrarDialogo(abierto); else cerrarMenu(); return; }
            if (!abierto) return;
            if (ev.key === 'Tab') atraparFoco(ev, abierto);
            if (abierto.id === 'visor' && ev.key === 'ArrowLeft') mostrarFoto(visor.indice - 1);
            if (abierto.id === 'visor' && ev.key === 'ArrowRight') mostrarFoto(visor.indice + 1);
        });

        /* WhatsApp general */
        $$('[data-whatsapp]').forEach(a => {
            a.href = enlaceWhatsApp('Hola! Me gustaría consultar por disponibilidad y tarifas en Complejo Santino.');
        });

        /* Consulta: el sistema no tiene un buzón, así que va por WhatsApp */
        $('#form-contacto').addEventListener('submit', function (ev) {
            ev.preventDefault();
            const v = (id) => $('#' + id).value.trim();
            if (!v('contactName') || !v('message')) { toast('Completá tu nombre y el mensaje.', 'error'); return; }
            abrirWhatsApp(
`Hola! Les escribo desde la web de Complejo Santino.

Asunto: ${v('subject') || 'Consulta general'}

${v('message')}

—
${v('contactName')}
${v('contactEmail')}`);
            this.reset();
            toast('Se abrió WhatsApp con tu consulta lista para enviar.');
        });

        /* Barra de abajo en celular: aparece al pasar la portada */
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(e => {
                const pasada = !e[0].isIntersecting && root.getAttribute('data-vista') === 'inicio';
                $('#cta-movil').classList.toggle('visible', pasada);
                $('.wsp-flotante').classList.toggle('visible', pasada);
            }, { threshold: 0.2 }).observe($('#inicio'));

            const marcarMenu = new IntersectionObserver(entradas => {
                entradas.forEach(e => {
                    const enlace = $(`.menu ul a[data-ir="${e.target.id}"]`);
                    if (enlace) enlace.setAttribute('aria-current', String(e.isIntersecting));
                });
            }, { rootMargin: '-45% 0px -50% 0px' });
            ['habitaciones', 'servicios', 'galeria', 'contacto'].forEach(id => marcarMenu.observe($('#' + id)));

            const revelar = new IntersectionObserver(entradas => {
                entradas.forEach(e => {
                    if (e.isIntersecting) { e.target.classList.add('visible'); revelar.unobserve(e.target); }
                });
            }, { rootMargin: '0px 0px -8% 0px' });
            $$('.revelar').forEach(el => revelar.observe(el));
        } else {
            $$('.revelar').forEach(el => el.classList.add('visible'));
            $('#cta-movil').classList.add('visible');
            $('.wsp-flotante').classList.add('visible');
        }

        cargarPrecios();

        const inicial = location.hash.slice(1);
        if (DESTINOS.indexOf(inicial) !== -1) {
            irA(inicial, { historial: false, instantaneo: true });
            // Las fuentes y fotos pueden correr la página: se reubica al terminar de cargar
            if (inicial !== 'reservas' && inicial !== 'inicio') {
                let tocado = false;
                ['wheel', 'touchstart', 'keydown'].forEach(n => window.addEventListener(n, () => (tocado = true), { once: true, passive: true }));
                const ubicar = () => { if (!tocado) $('#' + inicial).scrollIntoView({ behavior: 'instant' }); };
                window.addEventListener('load', () => { ubicar(); setTimeout(ubicar, 450); }, { once: true });
            }
        }
        actualizarBarra();
    }

    iniciar();
})();
