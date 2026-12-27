from alembic import context
from app.config import Settings, connect
from app.models import Base

def migrate(connection):
    context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()

supplied = context.config.attributes.get('connection')
if supplied is not None:
    migrate(supplied)
else:
    engine = connect(Settings().url)
    with engine.connect() as connection:
        migrate(connection)
    engine.dispose()
