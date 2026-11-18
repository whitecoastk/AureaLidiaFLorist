# Imagen del servidor de la tienda para Cloud Run. Se construye desde la raíz del repositorio:
#   gcloud run deploy aurea-lidia-tienda --source .        (Cloud Build usa este archivo)
#   docker build -t aurea-lidia-tienda .                   (prueba local)
# .dockerignore y .gcloudignore dejan fuera todo lo demás, en especial .env y cualquier llave.
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
# Dependencias del servidor (correo e imágenes). Se instalan exactamente las de package-lock.json.
COPY server/package.json server/package-lock.json server/
RUN cd server && npm ci --omit=dev --no-audit --no-fund
COPY server/src server/src
COPY server/dev server/dev
# Módulos compartidos con el sitio: validación del catálogo, lectura de la hoja y registro previo de arreglos.
COPY assets/core.js assets/sheet.js assets/
COPY data/products.json data/products.json
COPY catalog-source.json catalog-source.json
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server/src/main.mjs"]
