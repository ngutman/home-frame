FROM alpine:3.23
RUN apk add --no-cache python3 py3-aiohttp py3-pillow openssl ca-certificates
COPY server.py album.py settings.py /
CMD ["python3","-u","/server.py"]
