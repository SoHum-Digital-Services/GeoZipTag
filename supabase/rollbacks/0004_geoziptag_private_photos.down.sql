-- Undoes 0004: attendance photos open again for anyone who has their link.
update storage.buckets set public = true where id = 'geoziptag-photos';
