from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.schemas.academic import AcademicInput, AcademicRecord, Overview
from app.services.academics import document, ensure_academic_index, overview, present
from app.services.firebase import verified_uid

router = APIRouter(prefix="/api/academics", tags=["academic records"])


def owned_records(request: Request, response: Response, uid: str = Depends(verified_uid)):
    response.headers["Cache-Control"] = "no-store"
    records = request.app.state.db.academic_records
    try:
        if not request.app.state.academic_index_ready:
            ensure_academic_index(records)
            request.app.state.academic_index_ready = True
        yield records, uid
    except DuplicateKeyError:
        raise HTTPException(409, "This subject already exists in that semester.") from None
    except PyMongoError:
        raise HTTPException(503, "Academic records unavailable.") from None


def selector(record_id: str, uid: str):
    if not ObjectId.is_valid(record_id):
        raise HTTPException(404, "Record not found.")
    return {"_id": ObjectId(record_id), "uid": uid}


@router.get("")
def list_records(owner=Depends(owned_records)) -> Overview:
    return overview(*owner)


@router.post("", status_code=201)
def create_record(fields: AcademicInput, owner=Depends(owned_records)) -> AcademicRecord:
    records, uid = owner
    doc = {**document(fields), "uid": uid}
    records.insert_one(doc)
    return present(doc)


@router.put("/{record_id}")
def update_record(record_id: str, fields: AcademicInput,
                  owner=Depends(owned_records)) -> AcademicRecord:
    records, uid = owner
    doc = records.find_one_and_update(
        selector(record_id, uid), {"$set": document(fields)}, return_document=ReturnDocument.AFTER
    )
    if doc is None:
        raise HTTPException(404, "Record not found.")
    return present(doc)


@router.delete("/{record_id}", status_code=204)
def delete_record(record_id: str, owner=Depends(owned_records)):
    records, uid = owner
    if not records.delete_one(selector(record_id, uid)).deleted_count:
        raise HTTPException(404, "Record not found.")
    return Response(status_code=204)
