import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location("builder",Path(__file__).with_name("build-icc-profile.py"))
builder=importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)

class BuilderTests(unittest.TestCase):
    def test_approval_is_bound_to_inputs(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"approval.json"
            plan={"condition":"CRPC1","referenceSha256":"a"*64,"mappingSha256":"b"*64}
            record={**plan,"localEvaluationAuthorized":True,"basis":"Test fixture only"}
            path.write_text(json.dumps(record))
            self.assertEqual(builder.validate_approval(path,plan),record)
            for key,value in [("referenceSha256","x"),("mappingSha256","x"),("condition","CRPC3"),("basis",""),("localEvaluationAuthorized",False)]:
                path.write_text(json.dumps({**record,key:value}))
                with self.assertRaises(ValueError):
                    builder.validate_approval(path,plan)

    def test_reference_fingerprint_fails_closed(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"reference.txt"
            path.write_text("not the pinned reference")
            with self.assertRaisesRegex(ValueError,"pinned source"):
                builder.make_plan("CRPC1",path,path)

    def test_output_cannot_enter_repository(self):
        with self.assertRaisesRegex(ValueError,"outside the repository"):
            builder.run_build({},None,None,None,builder.ROOT/"src/icc")

if __name__=="__main__":
    unittest.main()
