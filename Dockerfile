FROM nginx:alpine

COPY index.html LICENSE /usr/share/nginx/html/
COPY src/app.js src/style.css /usr/share/nginx/html/src/
RUN nginx -t \
    && test -s /usr/share/nginx/html/index.html \
    && test -s /usr/share/nginx/html/src/app.js \
    && test -s /usr/share/nginx/html/src/style.css

EXPOSE 80
