CREATE UNIQUE INDEX IF NOT EXISTS inquiry_visit_reserved_slot
ON inquiries (json_extract(visit, '$.date'), json_extract(visit, '$.time'))
WHERE json_valid(visit) AND json_extract(visit, '$.status') = 'reserved';
