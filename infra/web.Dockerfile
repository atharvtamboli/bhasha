FROM node:24-bookworm-slim
WORKDIR /app
ARG API_ORIGIN
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV API_ORIGIN=$API_ORIGIN
COPY web/package*.json ./
RUN npm ci
COPY web .
RUN npm run build
EXPOSE 3000
CMD ["npm","start","--","--hostname","0.0.0.0"]

