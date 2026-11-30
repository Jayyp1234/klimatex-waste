from railway_sdk import define_railway, project, service
# This repository manages only its own resources in the environment. Other
# repositories export their own partial name.
# See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
PARTIAL = "ml-api"
@define_railway
def main(ctx=None):
    mlApi = service(
        "ml-api",
        build={ "buildEnvironment": "V3", "builder": "DOCKERFILE", "dockerfilePath": "Dockerfile" },
        healthcheck="/ready",
        healthcheckTimeout=120,
        replicas={ "iad": 1 },
    )
    return project("klimatex-waste-ml", variables={"managed": False}, resources=[mlApi])
