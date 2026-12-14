import {
    collection, getDocs, doc, query, where,
    runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { db } from "./firebase.js";

const origenSelect = document.getElementById("ubicacionOrigen");
const destinoSelect = document.getElementById("ubicacionDestino");
const contenedor = document.getElementById("articulosTransferencia");
const btnAgregar = document.getElementById("btnAgregarArticulo");
const btnTransferir = document.getElementById("btnTransferir");
const observacionGeneral = document.getElementById("observacionGeneral");

let stock = [];
let productos = [];
let ubicaciones = [];
let numeroArticulo = 0;

const nombreProducto = p => p.productoNombre || p.nombre || p.descripcion || "Producto sin nombre";

async function cargarDatos() {
    const [stockSnap, productosSnap, ubicacionesSnap] = await Promise.all([
        getDocs(collection(db, "stock")),
        getDocs(collection(db, "productos")),
        getDocs(collection(db, "ubicaciones"))
    ]);

    stock = [];
    stockSnap.forEach(d => {
        const x = d.data();
        const cantidad = Number(x.cantidad || 0);
        if (cantidad > 0) stock.push({
            id: d.id, ...x,
            ubicacionId: x.ubicacionId || x.ubicacionID || "",
            cantidad
        });
    });

    const mapa = new Map();
    productosSnap.forEach(d => {
        const x = d.data();
        if (x.activo === false) return;
        mapa.set(d.id, { id: d.id, ...x });
    });
    stock.forEach(s => {
        if (!mapa.has(s.productoId)) mapa.set(s.productoId, {
            id: s.productoId, nombre: s.productoNombre
        });
    });
    productos = [...mapa.values()].sort((a,b) =>
        (a.descripcion || a.nombre || "").localeCompare(b.descripcion || b.nombre || "")
    );

    ubicaciones = [];
    ubicacionesSnap.forEach(d => {
        const x = d.data();
        if (x.activo !== false) ubicaciones.push({
            id: d.id, nombre: x.nombre || x.descripcion || "Ubicación sin nombre"
        });
    });
    ubicaciones.sort((a,b) => a.nombre.localeCompare(b.nombre));

    ubicaciones.forEach(u => {
        const op1 = document.createElement("option");
        op1.value = u.id; op1.textContent = u.nombre;
        origenSelect.appendChild(op1);
        const op2 = document.createElement("option");
        op2.value = u.id; op2.textContent = u.nombre;
        destinoSelect.appendChild(op2);
    });
}

function crearArticulo() {
    numeroArticulo++;
    const el = document.createElement("div");
    el.className = "articulo-transferencia";
    el.innerHTML = `
        <hr><h3>Producto ${numeroArticulo}</h3>
        <label>Producto</label>
        <input class="buscador-producto" placeholder="Escribí para buscar un producto..." autocomplete="off">
        <div class="lista-productos"></div>
        <input type="hidden" class="producto-id">
        <label>Lote / existencia en origen</label>
        <select class="stock-origen" disabled><option value="">Primero seleccioná un producto y el origen</option></select>
        <label>Disponible en origen</label>
        <input class="disponible" type="text" readonly>
        <label>Cantidad a transferir</label>
        <input class="cantidad-transferir" type="number" min="0.01" step="any" placeholder="Ingresar cantidad">
        <label>Observación (opcional)</label>
        <textarea class="observacion-item" rows="2" placeholder="Observación del producto"></textarea>
        ${numeroArticulo > 1 ? '<button type="button" class="btn-eliminar-articulo">Quitar este producto</button>' : ""}
    `;

    const buscador = el.querySelector(".buscador-producto");
    const productoId = el.querySelector(".producto-id");
    const lista = el.querySelector(".lista-productos");
    const stockSelect = el.querySelector(".stock-origen");
    const disponible = el.querySelector(".disponible");

    buscador.addEventListener("input", () => {
        productoId.value = "";
        stockSelect.innerHTML = '<option value="">Seleccioná producto y origen</option>';
        stockSelect.disabled = true;
        disponible.value = "";
        lista.innerHTML = "";
        const texto = buscador.value.toLowerCase().trim();
        if (!texto) return;
        const coincidencias = productos.filter(p =>
            (p.descripcion || p.nombre || "").toLowerCase().includes(texto) ||
            String(p.codigo || p.codigoArt || "").toLowerCase().includes(texto)
        );
        if (!coincidencias.length) {
            lista.textContent = "No se encontraron productos.";
            return;
        }
        coincidencias.forEach(p => {
            const opcion = document.createElement("div");
            opcion.textContent = p.descripcion || p.nombre || "Producto sin nombre";
            opcion.addEventListener("click", () => {
                productoId.value = p.id;
                buscador.value = opcion.textContent;
                lista.innerHTML = "";
                cargarExistenciasFila(el);
            });
            lista.appendChild(opcion);
        });
    });

    stockSelect.addEventListener("change", () => {
        const item = stock.find(s => s.id === stockSelect.value);
        disponible.value = item ? `${item.cantidad} ${item.unidad || ""}` : "";
    });

    const quitar = el.querySelector(".btn-eliminar-articulo");
    if (quitar) quitar.addEventListener("click", () => el.remove());
    contenedor.appendChild(el);
    if (origenSelect.value) cargarExistenciasFila(el);
}

function cargarExistenciasFila(el) {
    const id = el.querySelector(".producto-id").value;
    const origenId = origenSelect.value;
    const select = el.querySelector(".stock-origen");
    const disponible = el.querySelector(".disponible");
    select.innerHTML = '<option value="">Seleccionar lote / existencia</option>';
    disponible.value = "";
    if (!id || !origenId) {
        select.disabled = true;
        return;
    }
    const existencias = stock.filter(s =>
        s.productoId === id && s.ubicacionId === origenId && Number(s.cantidad) > 0
    );
    existencias.forEach(s => {
        const op = document.createElement("option");
        op.value = s.id;
        op.textContent = `Lote: ${s.lote || "Sin lote"} · ${s.cantidad} ${s.unidad || ""}`;
        select.appendChild(op);
    });
    if (!existencias.length) {
        const op = document.createElement("option");
        op.value = ""; op.textContent = "Sin stock disponible en este origen";
        select.appendChild(op);
    }
    select.disabled = false;
}

origenSelect.addEventListener("change", () => {
    contenedor.querySelectorAll(".articulo-transferencia").forEach(cargarExistenciasFila);
    destinoSelect.value = "";
});
destinoSelect.addEventListener("change", () => {
    if (destinoSelect.value && destinoSelect.value === origenSelect.value) {
        alert("La ubicación de destino debe ser diferente a la de origen.");
        destinoSelect.value = "";
    }
});
btnAgregar.addEventListener("click", crearArticulo);

function obtenerItems() {
    const items = [];
    for (const el of contenedor.querySelectorAll(".articulo-transferencia")) {
        const productoId = el.querySelector(".producto-id").value;
        const stockId = el.querySelector(".stock-origen").value;
        const cantidad = Number(el.querySelector(".cantidad-transferir").value);
        const origen = stock.find(s => s.id === stockId);
        if (!productoId || !origen || origen.productoId !== productoId) {
            alert("Seleccioná un producto y su lote/existencia de origen en cada renglón.");
            el.querySelector(".buscador-producto").focus();
            return null;
        }
        if (!Number.isFinite(cantidad) || cantidad <= 0) {
            alert("Ingresá una cantidad válida para cada producto.");
            el.querySelector(".cantidad-transferir").focus();
            return null;
        }
        items.push({
            stockId, productoId, productoNombre: nombreProducto(origen),
            lote: String(origen.lote || ""), unidad: String(origen.unidad || ""),
            cantidad, observacion: el.querySelector(".observacion-item").value.trim()
        });
    }
    return items;
}

btnTransferir.addEventListener("click", async () => {
    if (!origenSelect.value) { alert("Seleccioná la ubicación de origen."); return; }
    if (!destinoSelect.value) { alert("Seleccioná la ubicación de destino."); return; }
    if (origenSelect.value === destinoSelect.value) { alert("El origen y el destino deben ser diferentes."); return; }

    const items = obtenerItems();
    if (!items || !items.length) return;

    // Agrupar renglones repetidos del mismo registro de origen.
    const origenes = new Map();
    items.forEach(item => {
        if (!origenes.has(item.stockId)) origenes.set(item.stockId, { ...item });
        else origenes.get(item.stockId).cantidad += item.cantidad;
    });

    for (const item of origenes.values()) {
        const disponible = stock.find(s => s.id === item.stockId)?.cantidad || 0;
        if (item.cantidad > disponible) {
            alert(`No podés transferir ${item.cantidad} ${item.unidad}. Solo hay ${disponible} disponibles en origen.`);
            return;
        }
    }

    const destino = ubicaciones.find(u => u.id === destinoSelect.value);
    if (!destino) { alert("No se encontró la ubicación de destino."); return; }

    let resumen = `¿Confirmar transferencia de ${items.length} producto(s)?\n\nOrigen: ${ubicaciones.find(u => u.id === origenSelect.value)?.nombre}\nDestino: ${destino.nombre}\n\n`;
    items.forEach((x,i) => resumen += `${i+1}. ${x.productoNombre} · Lote ${x.lote || "Sin lote"} · ${x.cantidad} ${x.unidad}\n`);
    if (!confirm(resumen)) return;

    btnTransferir.disabled = true;
    try {
        // Consultar posibles existencias de destino antes de abrir la transacción.
        const destinosPorClave = new Map();
        for (const item of origenes.values()) {
            const q = query(
                collection(db, "stock"),
                where("productoId", "==", item.productoId),
                where("lote", "==", item.lote),
                where("ubicacionId", "==", destinoSelect.value)
            );
            const snap = await getDocs(q);
            let encontrado = null;
            snap.forEach(d => {
                if (!encontrado && String(d.data().unidad || "").toLowerCase() === item.unidad.toLowerCase()) {
                    encontrado = { id: d.id };
                }
            });
            destinosPorClave.set(item.stockId, encontrado);
        }

        await runTransaction(db, async transaction => {
            // Todas las lecturas se realizan antes de cualquier escritura.
            const lecturas = new Map();
            for (const item of origenes.values()) {
                const ref = doc(db, "stock", item.stockId);
                const snap = await transaction.get(ref);
                if (!snap.exists()) throw new Error(`El stock de origen de ${item.productoNombre} ya no existe.`);
                lecturas.set(item.stockId, { ref, data: snap.data() });
            }

            const destinosLeidos = new Map();
            for (const item of origenes.values()) {
                const destinoExistente = destinosPorClave.get(item.stockId);
                if (destinoExistente) {
                    const ref = doc(db, "stock", destinoExistente.id);
                    const snap = await transaction.get(ref);
                    destinosLeidos.set(item.stockId, { ref, exists: snap.exists(), data: snap.exists() ? snap.data() : null });
                } else {
                    destinosLeidos.set(item.stockId, null);
                }
            }

            // Verificar stock actual antes de escribir.
            for (const item of origenes.values()) {
                const actual = Number(lecturas.get(item.stockId).data.cantidad || 0);
                if (item.cantidad > actual) {
                    throw new Error(`El stock de ${item.productoNombre} cambió. Disponible ahora: ${actual} ${item.unidad}.`);
                }
            }

            for (const item of origenes.values()) {
                const origenLeido = lecturas.get(item.stockId);
                const cantidadOrigen = Number(origenLeido.data.cantidad || 0);
                transaction.update(origenLeido.ref, {
                    cantidad: cantidadOrigen - item.cantidad,
                    actualizadoEn: serverTimestamp()
                });

                const destinoLeido = destinosLeidos.get(item.stockId);
                if (destinoLeido && destinoLeido.exists) {
                    transaction.update(destinoLeido.ref, {
                        cantidad: Number(destinoLeido.data.cantidad || 0) + item.cantidad,
                        actualizadoEn: serverTimestamp(),
                        observacion: item.observacion || observacionGeneral.value.trim() || destinoLeido.data.observacion || ""
                    });
                } else {
                    const nuevoRef = doc(collection(db, "stock"));
                    transaction.set(nuevoRef, {
                        productoId: item.productoId,
                        productoNombre: item.productoNombre,
                        lote: item.lote,
                        ubicacionId: destinoSelect.value,
                        ubicacionNombre: destino.nombre,
                        cantidad: item.cantidad,
                        unidad: item.unidad,
                        observacion: item.observacion || observacionGeneral.value.trim(),
                        creadoEn: serverTimestamp(),
                        actualizadoEn: serverTimestamp()
                    });
                }
            }
        });

        alert("✅ Transferencia múltiple realizada correctamente.");
        window.location.href = "stock.html";
    } catch (error) {
        console.error("ERROR EN TRANSFERENCIA MÚLTIPLE:", error);
        alert("❌ No se pudo realizar la transferencia.\n\n" + error.message);
    } finally {
        btnTransferir.disabled = false;
    }
});

document.addEventListener("click", event => {
    contenedor.querySelectorAll(".articulo-transferencia").forEach(el => {
        if (!el.querySelector(".buscador-producto").contains(event.target) &&
            !el.querySelector(".lista-productos").contains(event.target)) {
            el.querySelector(".lista-productos").innerHTML = "";
        }
    });
});

(async () => {
    try {
        await cargarDatos();
        crearArticulo();
        document.body.style.visibility = "visible";
    } catch (error) {
        console.error("Error iniciando transferencia:", error);
        alert("No se pudieron cargar los productos, ubicaciones y stock.");
        document.body.style.visibility = "visible";
    }
})();
