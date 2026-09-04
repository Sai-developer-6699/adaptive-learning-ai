from rest_framework import serializers
from django.contrib.auth import get_user_model

User = get_user_model()

class UserSerializer(serializers.ModelSerializer):
    effective_role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'name',
            'role',
            'effective_role',
            'must_change_password',
            'created_at',
            'is_active',
            'is_staff',
            'is_superuser',
        ]
        read_only_fields = ['created_at', 'is_staff', 'is_superuser']

    def get_effective_role(self, obj):
        if getattr(obj, 'role', '') == 'teacher' or obj.is_staff or obj.is_superuser:
            return 'teacher'
        if getattr(obj, 'role', '') == 'alumni':
            return 'alumni'
        return 'student'


class RegisterSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=True, max_length=254)
    name = serializers.CharField(required=True, max_length=255)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    password_confirm = serializers.CharField(write_only=True)
    
    class Meta:
        model = User
        fields = ['email', 'name', 'password', 'password_confirm']
    
    def validate(self, data):
        if data['password'] != data['password_confirm']:
            raise serializers.ValidationError("Passwords don't match")
        return data
    
    def create(self, validated_data):
        validated_data.pop('password_confirm')
        user = User.objects.create_user(**validated_data)
        
        # Automatically enroll user as a student under default PlacementCell
        from .models import PlacementCell, Student
        cell, _ = PlacementCell.objects.get_or_create(
            name="NeuroTutor Academy",
            defaults={"domain": "neurotutor.ai", "is_active": True}
        )
        Student.objects.create(
            user=user,
            college=cell,
            roll_number=f"NT-{user.id:04d}",
            cohort_year=2026,
            branch="CS"
        )
        return user


from .models import Question

class QuestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Question
        fields = ['id', 'text', 'concept', 'difficulty', 'bloom_level', 'category', 'sub_category', 'ideal_duration_seconds']
        # Do not include 'correct_answer' to prevent cheating
