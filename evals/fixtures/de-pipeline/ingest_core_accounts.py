# Synthetic fixture with deliberate problems, for ingestion and bundle evals.
# Databricks notebook source
from pyspark.sql import functions as F

path = "landing/core/accounts/"

df = (spark.read
      .option("header", "true")
      .option("inferSchema", "true")
      .option("mode", "DROPMALFORMED")
      .csv(path))

df = df.withColumn("loaded_at", F.current_timestamp())

df.write.mode("append").saveAsTable("prod_catalog.bronze.core_accounts")
