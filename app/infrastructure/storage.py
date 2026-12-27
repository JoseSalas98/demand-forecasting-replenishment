"""Puerto e implementaciones de almacenamiento de objetos (MinIO S3 y disco local)."""

from __future__ import annotations

import hashlib
from io import BytesIO
from pathlib import Path
from typing import Protocol


class ObjectStorageError(RuntimeError):
    """Error al leer o escribir artefactos en el almacenamiento de objetos."""


class ObjectStorage(Protocol):
    """Contrato único para almacenar y recuperar modelos, manifests y Parquet."""

    def exists(self, key: str) -> bool: ...

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str: ...

    def get_bytes(self, key: str) -> bytes: ...

    def list_keys(self, prefix: str = "") -> list[str]: ...

    def sha256(self, key: str) -> str: ...


class LocalObjectStorage:
    """Adaptador sobre sistema de archivos local para pruebas y desarrollo sin MinIO."""

    def __init__(self, base_dir: Path | str):
        self.base_dir = Path(base_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _resolve(self, key: str) -> Path:
        clean = key.lstrip("/").replace("\\", "/")
        candidate = (self.base_dir / clean).resolve()
        if self.base_dir not in candidate.parents and candidate != self.base_dir:
            raise ObjectStorageError(f"Clave fuera de almacenamiento permitido: {key}")
        return candidate

    def exists(self, key: str) -> bool:
        return self._resolve(key).is_file()

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        target = self._resolve(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return hashlib.sha256(data).hexdigest()

    def get_bytes(self, key: str) -> bytes:
        target = self._resolve(key)
        if not target.is_file():
            raise ObjectStorageError(f"Objeto no encontrado: {key}")
        return target.read_bytes()

    def list_keys(self, prefix: str = "") -> list[str]:
        clean = prefix.lstrip("/").replace("\\", "/")
        results: list[str] = []
        for path in self.base_dir.rglob("*"):
            if path.is_file():
                rel = path.relative_to(self.base_dir).as_posix()
                if rel.startswith(clean):
                    results.append(rel)
        return sorted(results)

    def sha256(self, key: str) -> str:
        return hashlib.sha256(self.get_bytes(key)).hexdigest()


class MinioObjectStorage:
    """Adaptador S3-compatible para almacenar modelos y Parquet en MinIO."""

    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        bucket: str = "ddr-artifacts",
        secure: bool = False,
    ):
        from minio import Minio

        self.bucket = bucket
        self.client = Minio(
            endpoint=endpoint,
            access_key=access_key,
            secret_key=secret_key,
            secure=secure,
        )
        if not self.client.bucket_exists(self.bucket):
            self.client.make_bucket(self.bucket)

    def exists(self, key: str) -> bool:
        from minio.error import S3Error

        try:
            self.client.stat_object(self.bucket, key.lstrip("/"))
            return True
        except S3Error:
            return False

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        clean = key.lstrip("/")
        self.client.put_object(
            self.bucket,
            clean,
            BytesIO(data),
            length=len(data),
            content_type=content_type,
        )
        return hashlib.sha256(data).hexdigest()

    def get_bytes(self, key: str) -> bytes:
        clean = key.lstrip("/")
        response = self.client.get_object(self.bucket, clean)
        try:
            return response.read()
        finally:
            response.close()
            response.release_conn()

    def list_keys(self, prefix: str = "") -> list[str]:
        return sorted(
            obj.object_name
            for obj in self.client.list_objects(self.bucket, prefix=prefix.lstrip("/"), recursive=True)
            if obj.object_name
        )

    def sha256(self, key: str) -> str:
        return hashlib.sha256(self.get_bytes(key)).hexdigest()
